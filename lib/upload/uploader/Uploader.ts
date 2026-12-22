/*!
 * SPDX-FileCopyrightText: 2022 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { IFolder } from '../../node/folder.ts'
import type { IUpload, Upload } from './Upload.ts'
import type { ConflictsCallback } from './UploadFileTree.ts'

import { getCurrentUser } from '@nextcloud/auth'
import PQueue from 'p-queue'
import { TypedEventTarget } from 'typescript-event-target'
import { defaultRemoteURL, defaultRootPath } from '../../dav/dav.ts'
import { FileType, Folder } from '../../node/index.ts'
import { Permission } from '../../permissions.ts'
import logger from '../../utils/logger.ts'
import { getMaxChunksSize, getMaxParallelUploads } from '../utils/config.ts'
import { Directory } from '../utils/fileTree.ts'
import { Eta } from './Eta.ts'
import { isFinalStatus, UploadStatus } from './Upload.ts'
import { UploadFile } from './UploadFile.ts'
import { UploadFileTree } from './UploadFileTree.ts'

export const UploaderStatus = Object.freeze({
	IDLE: 0,
	UPLOADING: 1,
	PAUSED: 2,
})

type TUploaderStatus = typeof UploaderStatus[keyof typeof UploaderStatus]

export interface IUploaderStatistics {
	/**
	 * Estimated time in seconds. If the time is not yet estimated, it will return `Infinity`.
	 */
	eta: number
	/**
	 * The progress in percentage (0-100) done.
	 */
	progress: number
	/**
	 * Transfer speed in bytes per second. Returns `-1` if not yet estimated.
	 */
	speed: number
	/**
	 * Get the speed in human readable format using file sizes like 10KB/s. Returns the empty string if not yet estimated.
	 */
	speedReadable: string
}

interface BaseOptions {
	/**
	 * Abort signal to cancel the upload
	 */
	signal?: AbortSignal
}

interface UploadOptions extends BaseOptions {
	/**
	 * The root folder where to upload, as an absolute WebDAV source URL.
	 * Allows to override the current destination of the uploader for this upload,
	 * without changing the destination for any other upload.
	 */
	root?: string

	/**
	 * Number of retries for the upload
	 *
	 * @default 5
	 */
	retries?: number
}

interface BatchUploadOptions extends UploadOptions {
	callback?: ConflictsCallback
}

interface UploaderEventsMap {
	/**
	 * Dispatched when the uploader is paused
	 */
	paused: CustomEvent
	/**
	 * Dispatched when the uploader is resumed
	 */
	resumed: CustomEvent
	/**
	 * Dispatched when the uploader has finished all uploads (successfully, failed or cancelled)
	 */
	finished: CustomEvent
	/**
	 * Dispatched when the uploader has been reset
	 */
	reset: CustomEvent

	/**
	 * Dispatched when a new upload has been started.
	 */
	uploadStarted: CustomEvent<IUpload>
	/**
	 * Dispatched when an upload has made progress (e.g. a chunk has been uploaded).
	 */
	uploadProgress: CustomEvent<IUpload>
	/**
	 * Dispatched when an upload has finished (successfully, failed or cancelled).
	 */
	uploadFinished: CustomEvent<IUpload>
}

export class Uploader extends TypedEventTarget<UploaderEventsMap> {
	#eta = new Eta()
	#destinationFolder: IFolder
	#customHeaders: Map<string, string> = new Map()
	#uploadQueue: (Upload & IUpload)[] = []
	/** Sum of the total bytes of all queued uploads */
	#totalBytes = 0
	/** Sum of the uploaded bytes of all queued uploads */
	#uploadedBytes = 0
	/** Number of queued uploads that have not yet ended */
	#unfinishedUploads = 0
	#jobQueue: PQueue = new PQueue({
		concurrency: getMaxParallelUploads(),
	})

	/**
	 * Initialize uploader
	 *
	 * @param isPublic are we in public mode ?
	 * @param destinationFolder the context folder to operate, relative to the root folder
	 */
	constructor(
		isPublic = false,
		destinationFolder?: IFolder,
	) {
		super()
		if (!destinationFolder) {
			const source = `${defaultRemoteURL}${defaultRootPath}`
			let owner: string

			if (isPublic) {
				owner = 'anonymous'
			} else {
				const user = getCurrentUser()?.uid
				if (!user) {
					throw new Error('User is not logged in')
				}
				owner = user
			}

			destinationFolder = new Folder({
				id: 0,
				owner,
				permissions: Permission.ALL,
				root: defaultRootPath,
				source,
			})
		}
		this.#destinationFolder = destinationFolder

		logger.debug('Upload workspace initialized', {
			root: this.#destinationFolder.source,
			isPublic,
			maxChunksSize: getMaxChunksSize(),
		})
	}

	public get status(): TUploaderStatus {
		if (this.#jobQueue.isPaused) {
			return UploaderStatus.PAUSED
		}
		if (this.#jobQueue.pending > 0 || this.#jobQueue.size > 0) {
			return UploaderStatus.UPLOADING
		}
		return UploaderStatus.IDLE
	}

	/**
	 * Get the upload destination folder
	 */
	public get destination(): IFolder {
		return this.#destinationFolder
	}

	/**
	 * Set the upload destination path relative to the root folder
	 */
	public set destination(folder: IFolder) {
		if (!folder || folder.type !== FileType.Folder || !folder.source) {
			throw new Error('Invalid destination folder')
		}

		logger.debug('Destination set', { folder })
		this.#destinationFolder = folder
	}

	/**
	 * Get registered custom headers for uploads
	 */
	public get customHeaders(): Map<string, string> {
		return structuredClone(this.#customHeaders)
	}

	/**
	 * Set a custom header
	 *
	 * @param name The header to set
	 * @param value The string value
	 */
	public setCustomHeader(name: string, value: string = ''): void {
		this.#customHeaders.set(name, value)
	}

	/**
	 * Unset a custom header
	 *
	 * @param name The header to unset
	 */
	public deleteCustomerHeader(name: string): void {
		this.#customHeaders.delete(name)
	}

	/**
	 * Get the upload queue
	 */
	public get queue(): IUpload[] {
		return [...this.#uploadQueue]
	}

	/**
	 * Get current statistics of the uploader.
	 */
	public get statistics(): IUploaderStatistics {
		return {
			eta: this.#eta.time,
			progress: this.#eta.progress,
			speed: this.#eta.speed,
			speedReadable: this.#eta.speedReadable,
		}
	}

	/**
	 * Pause the uploader.
	 * Already started uploads will continue, but all other (not yet started) uploads
	 * will be paused until `start()` is called.
	 */
	public async pause() {
		this.#jobQueue.pause()
		this.#eta.pause()
		await this.#jobQueue.onPendingZero()
		this.dispatchTypedEvent('paused', new CustomEvent('paused'))
		logger.debug('Uploader paused')
	}

	/**
	 * Resume any pending upload(s)
	 */
	public start() {
		this.#jobQueue.start()
		this.#eta.resume()
		this.dispatchTypedEvent('resumed', new CustomEvent('resumed'))
		logger.debug('Uploader resumed')
	}

	public reset() {
		for (const upload of this.#uploadQueue) {
			upload.onChange = undefined
			if (upload.status !== UploadStatus.FINISHED && upload.status !== UploadStatus.FAILED) {
				upload.cancel()
			}
		}

		this.#uploadQueue = []
		this.#totalBytes = 0
		this.#uploadedBytes = 0
		this.#unfinishedUploads = 0
		this.#jobQueue.clear()
		// Resume the (now empty) job queue so a reset always returns to the IDLE
		// state — otherwise a reset while paused would leave the uploader stuck
		// reporting PAUSED and block any subsequent upload.
		this.#jobQueue.start()
		this.#eta.reset()
		this.dispatchTypedEvent('reset', new CustomEvent('reset'))
		logger.debug('Uploader reset')
	}

	/**
	 * Uploads multiple files or folders while preserving the relative path (if available)
	 *
	 * @param destination The destination path relative to the root folder. e.g. /foo/bar (a file "a.txt" will be uploaded then to "/foo/bar/a.txt")
	 * @param files The files and/or folders to upload
	 * @param options - optional parameters
	 * @param options.callback Callback that receives the nodes in the current folder and the current path to allow resolving conflicts, all nodes that are returned will be uploaded (if a folder does not exist it will be created)
	 * @throws {UploadCancelledError} - If the upload was canceled by the user via the abort signal
	 *
	 * @example
	 * ```ts
	 * // For example this is from handling the onchange event of an input[type=file]
	 * async handleFiles(files: File[]) {
	 *   this.uploads = await this.uploader.batchUpload('uploads', files, { callback: this.handleConflicts })
	 * }
	 *
	 * async handleConflicts(nodes: File[], currentPath: string) {
	 *   const conflicts = getConflicts(nodes, this.fetchContent(currentPath))
	 *   if (conflicts.length === 0) {
	 *     // No conflicts so upload all
	 *     return nodes
	 *   } else {
	 *     // Open the conflict picker to resolve conflicts
	 *     try {
	 *       const { selected, renamed } = await openConflictPicker(currentPath, conflicts, this.fetchContent(currentPath), { recursive: true })
	 *       return [...selected, ...renamed]
	 *     } catch (e) {
	 *       return false
	 *     }
	 *   }
	 * }
	 * ```
	 */
	public async batchUpload(
		destination: string,
		files: (File | FileSystemEntry)[],
		options?: BatchUploadOptions,
	): Promise<IUpload[]> {
		const rootFolder = new Directory('')
		await rootFolder.addChildren(files)
		// create a meta upload to ensure all ongoing child requests are listed
		const target = this.#resolveTarget(destination, options?.root)
		const headers = Object.fromEntries(this.#customHeaders.entries())
		const _callback = options?.callback
		// The callback is adjusted to be called with the path relative to the upload target
		// instead of the full absolute URL.
		const callback = _callback && ((nodes: string[], path: string) => _callback(nodes, path.substring(target.length).replace(/^\//, '')))
		const upload = new UploadFileTree(
			target,
			rootFolder,
			{ ...options, callback, headers },
		)
		if (options?.signal) {
			this.#attachAbortSignal(options.signal, upload)
		}

		const uploads = [...upload.initialize(), upload]
		for (const upload of uploads) {
			this.#attachEventListeners(upload)
		}
		this.#uploadQueue.push(...uploads)
		this.#startTracking()
		this.dispatchTypedEvent('uploadStarted', new CustomEvent('uploadStarted', { detail: upload }))
		await upload.start(this.#jobQueue)
		return uploads
	}

	/**
	 * Upload a file to the given path
	 *
	 * @param destination - The destination path relative to the root folder. e.g. /foo/bar.txt
	 * @param fileHandle - The file to upload
	 * @param options - Optional parameters
	 */
	public async upload(destination: string, fileHandle: File | FileSystemFileEntry, options?: UploadOptions): Promise<IUpload> {
		const target = this.#resolveTarget(destination, options?.root)
		const headers = Object.fromEntries(this.#customHeaders.entries())
		const upload = new UploadFile(target, fileHandle, { ...options, headers })
		if (options?.signal) {
			this.#attachAbortSignal(options.signal, upload)
		}

		this.#attachEventListeners(upload)
		this.#uploadQueue.push(upload)
		this.#startTracking()
		this.dispatchTypedEvent('uploadStarted', new CustomEvent('uploadStarted', { detail: upload }))
		await upload.start(this.#jobQueue)
		return upload
	}

	/**
	 * Cancel the upload when the caller provided abort signal is aborted.
	 *
	 * @param signal - The abort signal provided by the caller
	 * @param upload - The upload to cancel when the signal is aborted
	 */
	#attachAbortSignal(signal: AbortSignal, upload: IUpload): void {
		if (signal.aborted) {
			upload.cancel()
			return
		}
		signal.addEventListener('abort', () => upload.cancel(), { once: true })
	}

	/**
	 * Resolve the absolute upload target for a destination relative to the root folder.
	 *
	 * @param destination - The destination path relative to the root folder
	 * @param root - Optional root to use instead of the current uploader destination
	 */
	#resolveTarget(destination: string, root?: string): string {
		const base = root ?? this.#destinationFolder.source
		return `${base.replace(/\/$/, '')}/${destination.replace(/^\//, '')}`
	}

	/**
	 * Start the statistics tracking for a newly queued upload.
	 * The ETA is only resumed when the uploader is not paused,
	 * so that uploads added while paused do not skew the speed estimation.
	 */
	#startTracking() {
		if (this.status !== UploaderStatus.PAUSED) {
			this.#eta.resume()
		}
	}

	/**
	 * Handle the progress event of an upload.
	 * Update the ETA and dispatch a progress event for the uploader.
	 *
	 * @param event - The progress event of an upload
	 */
	#onProgress(event: CustomEvent<IUpload>) {
		this.#eta.update(this.#uploadedBytes, this.#totalBytes)
		this.dispatchTypedEvent('uploadProgress', new CustomEvent('uploadProgress', { detail: event.detail }))
	}

	/**
	 * Handle the finished event of an upload.
	 *
	 * 1. Update the progress
	 * 2. if all uploads are finished dispatch a finished event for the uploader and clear the queue
	 *
	 * @param event - The finished event of an upload
	 */
	async #onFinished(event: CustomEvent<IUpload>) {
		this.#onProgress(event)
		this.dispatchTypedEvent('uploadFinished', new CustomEvent('uploadFinished', { detail: event.detail }))

		if (this.#unfinishedUploads === 0) {
			await this.#jobQueue.onIdle()
			this.dispatchTypedEvent('finished', new CustomEvent('finished'))
			this.reset()
		}
	}

	/**
	 * Attach progress listeners to an upload and add it to the totals of all queued uploads.
	 *
	 * @param upload - The upload to attach listeners to
	 */
	#attachEventListeners(upload: Upload & IUpload) {
		this.#totalBytes += upload.totalBytes
		this.#uploadedBytes += upload.uploadedBytes
		this.#unfinishedUploads += isFinalStatus(upload.status) ? 0 : 1
		upload.onChange = (totalBytes, uploadedBytes, unfinished) => {
			this.#totalBytes += totalBytes
			this.#uploadedBytes += uploadedBytes
			this.#unfinishedUploads += unfinished
		}
		upload.addEventListener('progress', this.#onProgress.bind(this))
		upload.addEventListener('finished', this.#onFinished.bind(this))
	}
}
