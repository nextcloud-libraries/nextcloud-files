/*!
 * SPDX-FileCopyrightText: 2022 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type PQueue from 'p-queue'

import { TypedEventTarget } from 'typescript-event-target'

export const UploadStatus = Object.freeze({
	/** The upload was initialized */
	INITIALIZED: 0,
	/** The upload was scheduled but is not yet uploading */
	SCHEDULED: 1,
	/** The upload itself is running */
	UPLOADING: 2,
	/** Chunks are being assembled */
	ASSEMBLING: 3,
	/** The upload finished successfully */
	FINISHED: 4,
	/** The upload was cancelled by the user */
	CANCELLED: 5,
	/** The upload failed */
	FAILED: 6,
})

export type TUploadStatus = typeof UploadStatus[keyof typeof UploadStatus]

/**
 * Listener for changes of an upload, called with the differences of its total bytes,
 * of its uploaded bytes and of the number of unfinished uploads (-1 when it ends).
 */
export type UploadChangeListener = (totalBytes: number, uploadedBytes: number, unfinished: number) => void

/**
 * Check if the upload has ended with the given status (successfully or not).
 *
 * @param status - The status of the upload
 */
export function isFinalStatus(status: TUploadStatus): boolean {
	return status === UploadStatus.FINISHED
		|| status === UploadStatus.CANCELLED
		|| status === UploadStatus.FAILED
}

interface UploadEvents {
	finished: CustomEvent<IUpload>
	progress: CustomEvent<IUpload>
}

export interface IUpload extends TypedEventTarget<UploadEvents> {
	/**
	 * The source of the upload
	 */
	readonly source: string
	/**
	 * Whether the upload is chunked or not
	 */
	readonly isChunked: boolean
	/**
	 * The total size of the upload in bytes
	 */
	readonly totalBytes: number
	/**
	 * Timestamp of when the upload started.
	 * Will return `undefined` if the upload has not started yet.
	 */
	readonly startTime?: number
	/**
	 * The number of bytes that have been uploaded so far
	 */
	readonly uploadedBytes: number
	/**
	 * The current status of the upload
	 */
	readonly status: TUploadStatus
	/**
	 * The internal abort signal
	 */
	readonly signal: AbortSignal

	/**
	 * The children of this upload.
	 * - For a file upload, this will be an empty array.
	 * - For a folder upload, this will be the uploads of the children files and folders.
	 */
	readonly children: IUpload[]

	/**
	 * Cancels the upload
	 */
	cancel(): void
}

export interface IUploadOptions {
	headers: Record<string, string>
	noChunking: boolean
	retries: number
}

export abstract class Upload<CustomOpts = object> extends TypedEventTarget<UploadEvents> implements Partial<IUpload> {
	#abortController = new AbortController()
	protected readonly options: IUploadOptions & CustomOpts

	private _status: TUploadStatus = UploadStatus.INITIALIZED
	private _totalBytes: number = 0
	private _uploadedBytes: number = -1

	/**
	 * Listener informed about every change of the bytes and the status of this upload
	 */
	public onChange?: UploadChangeListener

	protected constructor(options: Partial<IUploadOptions> & CustomOpts) {
		super()
		this.options = {
			headers: {},
			noChunking: false,
			retries: 5,
			...options,
		}
	}

	/**
	 * The destination of this upload.
	 * This is *not* URL encoded, it is encoded when the upload requests are made.
	 */
	public abstract source: string

	get status(): TUploadStatus {
		return this._status
	}

	set status(status: TUploadStatus) {
		this.onChange?.(0, 0, Number(isFinalStatus(this._status)) - Number(isFinalStatus(status)))
		this._status = status
	}

	get totalBytes(): number {
		return this._totalBytes
	}

	set totalBytes(bytes: number) {
		this.onChange?.(bytes - this._totalBytes, 0, 0)
		this._totalBytes = bytes
	}

	get uploadedBytes(): number {
		return this._uploadedBytes
	}

	set uploadedBytes(bytes: number) {
		this.onChange?.(0, bytes - this._uploadedBytes, 0)
		this._uploadedBytes = bytes
	}

	get signal(): AbortSignal {
		return this.#abortController.signal
	}

	/**
	 * Move this upload to a new destination.
	 *
	 * This is needed when a parent folder is renamed while resolving conflicts,
	 * as the child uploads are already initialized with the previous destination.
	 *
	 * @param source - The new destination of this upload
	 */
	public rebase(source: string): void {
		this.source = source
	}

	/**
	 * Cancels the upload
	 */
	public cancel(): void {
		this.#abortController.abort()
	}

	/**
	 * Get the children of this upload.
	 * For a file upload, this will be an empty array, for a folder upload, this will be the uploads of the children files and folders.
	 */
	public get children(): IUpload[] {
		return []
	}

	/**
	 * Start the upload
	 *
	 * @param queue - The job queue. It is used to limit the number of concurrent upload jobs.
	 */
	public abstract start(queue: PQueue): Promise<void>
}
