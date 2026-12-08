/*
 * SPDX-FileCopyrightText: 2023 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { DAVResultResponseProps, FileStat, ResponseDataDetailed, WebDAVClient } from 'webdav'
import type { Node, NodeData } from '../node/index.ts'

import { getCurrentUser, getRequestToken, onRequestTokenUpdate } from '@nextcloud/auth'
import { generateRemoteUrl } from '@nextcloud/router'
import { getSharingToken, isPublicShare } from '@nextcloud/sharing/public'
import { createClient, getPatcher } from 'webdav'
import { File, Folder, NodeStatus } from '../node/index.ts'
import logger from '../utils/logger.ts'
import { parsePermissions } from './davPermissions.ts'
import { getFavoritesReport } from './davProperties.ts'

/**
 * Nextcloud DAV result response
 */
interface ResponseProps extends DAVResultResponseProps {
	creationdate: string
	permissions: string
	mime: string
	fileid: number
	size: number
	'owner-id': string | number
}

/**
 * Get the DAV root path for the current user or public share
 */
export function getRootPath(): string {
	if (isPublicShare()) {
		return `/files/${getSharingToken()}`
	}
	return `/files/${getCurrentUser()?.uid}`
}

/**
 * The DAV root path for the current user
 * This is a cached version of `getRemoteURL`
 */
export const defaultRootPath = getRootPath()

/**
 * Get the DAV remote URL used as base URL for the WebDAV client
 * It also handles public shares
 */
export function getRemoteURL(): string {
	const url = generateRemoteUrl('dav')
	if (isPublicShare()) {
		return url.replace('remote.php', 'public.php')
	}
	return url
}

/**
 * The DAV remote URL used as base URL for the WebDAV client
 * This is a cached version of `getRemoteURL`
 */
export const defaultRemoteURL = getRemoteURL()

/**
 * Marks the requests of clients that opted out of the expired session handling.
 * Only used between the client and the fetch patch, never sent to the server.
 */
const IGNORE_EXPIRED_SESSION_HEADER = 'X-NC-Files-Ignore-Expired-Session'

/**
 * When the page was last reloaded because of an expired session
 */
const EXPIRED_SESSION_RELOAD_KEY = '@nextcloud/files:expired-session-reload'

/**
 * Do not reload again within this delay, in case the reload did not help
 */
const EXPIRED_SESSION_RELOAD_DELAY = 30 * 1000

export interface GetClientOptions {
	/**
	 * Reload the page when a request fails because the user session expired,
	 * so the user gets to the login instead of seeing errors.
	 * Disable it for clients where a 401 is expected.
	 *
	 * @default true
	 */
	reloadExpiredSession?: boolean
}

/**
 * Get a WebDAV client configured to include the Nextcloud request token
 *
 * @param remoteURL The DAV server remote URL
 * @param headers Optional additional headers to set for every request
 * @param options Optional client options
 */
export function getClient(remoteURL = defaultRemoteURL, headers: Record<string, string> = {}, options: GetClientOptions = {}) {
	const client = createClient(remoteURL, { headers })
	const { reloadExpiredSession = true } = options

	/**
	 * Set headers for DAV requests
	 *
	 * @param token CSRF token
	 */
	function setHeaders(token: string | null) {
		client.setHeaders({
			...headers,
			// Add this so the server knows it is an request from the browser
			'X-Requested-With': 'XMLHttpRequest',
			// Inject user auth
			requesttoken: token ?? '',
			...(reloadExpiredSession ? {} : { [IGNORE_EXPIRED_SESSION_HEADER]: 'true' }),
		})
	}

	// refresh headers when request token changes
	onRequestTokenUpdate(setHeaders)
	setHeaders(getRequestToken())

	/**
	 * Allow to override the METHOD to support dav REPORT
	 *
	 * @see https://github.com/perry-mitchell/webdav-client/blob/8d9694613c978ce7404e26a401c39a41f125f87f/source/request.ts
	 */
	const patcher = getPatcher()
	// eslint-disable-next-line @typescript-eslint/ban-ts-comment
	// @ts-ignore
	// https://github.com/perry-mitchell/hot-patcher/issues/6
	patcher.patch('fetch', async (url: string, options: RequestInit): Promise<Response> => {
		const headers = options.headers as Record<string, string>
		if (headers?.method) {
			options.method = headers.method
			delete headers.method
		}

		const ignoreExpiredSession = headers?.[IGNORE_EXPIRED_SESSION_HEADER] !== undefined
		if (ignoreExpiredSession) {
			delete headers[IGNORE_EXPIRED_SESSION_HEADER]
		}

		const response = await fetch(url, options)
		if (!ignoreExpiredSession) {
			reloadOnExpiredSession(url, response)
		}
		return response
	})

	return client
}

/**
 * Reload the page if the request failed because the user session expired.
 * The server then sends the user to the login, and back to this page after it.
 *
 * Only for requests to this instance's DAV endpoint from a logged-in page:
 * the fetch patch is shared by every webdav client on the page.
 *
 * @param url The requested URL
 * @param response The response, left untouched
 */
function reloadOnExpiredSession(url: string, response: Response): void {
	if (response.status !== 401
		|| getCurrentUser() === null
		|| isPublicShare()
		|| !new URL(url, window.location.href).href.startsWith(generateRemoteUrl('dav'))) {
		return
	}

	try {
		const lastReload = Number(window.sessionStorage.getItem(EXPIRED_SESSION_RELOAD_KEY))
		if (Date.now() - lastReload < EXPIRED_SESSION_RELOAD_DELAY) {
			return
		}
		window.sessionStorage.setItem(EXPIRED_SESSION_RELOAD_KEY, String(Date.now()))
	} catch {
		// Without the storage there is no loop guard, so do not reload at all
		return
	}

	logger.error(`Request to ${url} failed because the user session expired. Reloading the page …`)
	const oc = window.OC as { reload?: () => void } | undefined
	if (oc?.reload) {
		oc.reload()
	} else {
		window.location.reload()
	}
}

/**
 * Use WebDAV to query for favorite Nodes
 *
 * @param options - Options for the favorite query
 * @param options.client - The WebDAV client to use for performing the request
 * @param options.path - Base path for the favorites, if unset all favorites are queried
 * @param options.davRoot - The root path for the DAV user (defaults to `defaultRootPath`)
 * @param options.signal - Optional abort signal to cancel the request
 *
 * @example
 * ```js
 * import { getFavoriteNodes } from '@nextcloud/files'
 *
 * // query favorites for the root
 * const favorites = await getFavoriteNodes()
 * ```
 * @example
 * ```js
 * // Advanced usage with custom client and path
 * import { getClient, defaultRootPath, getFavoriteNodes } from '@nextcloud/files'
 *
 * const client = getClient()
 * const controller = new AbortController()
 * const favoritesPromise = getFavoriteNodes({ client, path: '/some/folder', signal: controller.signal })
 * // you can abort the request if needed
 * controller.abort()
 * // or await the result
 * const favorites = await favoritesPromise
 * ```
 */
export async function getFavoriteNodes(options: { client?: WebDAVClient, path?: string, davRoot?: string, signal?: AbortSignal } = {}): Promise<Node[]> {
	const client = options.client ?? getClient()
	const path = options.path ?? '/'
	const davRoot = options.davRoot ?? defaultRootPath

	const contentsResponse = await client.getDirectoryContents(`${davRoot}${path}`, {
		signal: options.signal,
		details: true,
		data: getFavoritesReport(),
		headers: {
			// see getClient for patched webdav client
			method: 'REPORT',
		},
		includeSelf: true,
	}) as ResponseDataDetailed<FileStat[]>

	return contentsResponse.data
		.filter((node) => node.filename !== path) // exclude current dir
		.map((result) => resultToNode(result, davRoot))
}

/**
 * Convert DAV result `FileStat` to `Node`
 *
 * @param node The DAV result
 * @param filesRoot The DAV files root path
 * @param remoteURL The DAV server remote URL (same as on `getClient`)
 */
export function resultToNode(node: FileStat, filesRoot = defaultRootPath, remoteURL = defaultRemoteURL): Node {
	let userId = getCurrentUser()?.uid
	if (isPublicShare()) {
		userId = userId ?? 'anonymous'
	} else if (!userId) {
		throw new Error('No user id found')
	}

	const props = node.props as ResponseProps
	const permissions = parsePermissions(props?.permissions)
	const owner = String(props?.['owner-id'] || userId)
	const id = props.fileid || 0

	const mtime = new Date(Date.parse(node.lastmod))
	const crtime = new Date(Date.parse(props.creationdate))

	// Some DAV endpoints return a full path in the filename including root (base) path and remote URL path
	// For example, SEARCH request returns "/root-base/remote.php/dav/files/user/test.txt" instead of "/files/user/test.txt"
	// Strip the remote URL path to normalize the source
	const remotePath = new URL(remoteURL).pathname.replace(/\/$/, '')
	const filenameWithoutRemotePath = node.filename.startsWith(remotePath) ? node.filename.slice(remotePath.length) : node.filename
	const source = remoteURL + filenameWithoutRemotePath

	const nodeData: NodeData = {
		id,
		source,
		mtime: !isNaN(mtime.getTime()) && mtime.getTime() !== 0 ? mtime : undefined,
		crtime: !isNaN(crtime.getTime()) && crtime.getTime() !== 0 ? crtime : undefined,
		mime: node.mime || 'application/octet-stream',
		// Manually cast to work around for https://github.com/perry-mitchell/webdav-client/pull/380
		displayname: props.displayname !== undefined ? String(props.displayname) : undefined,
		size: props?.size || Number.parseInt(props.getcontentlength || '0'),
		// The fileid is set to -1 for failed requests
		status: id < 0 ? NodeStatus.FAILED : undefined,
		permissions,
		owner,
		root: filesRoot,
		attributes: {
			...node,
			...props,
			hasPreview: props?.['has-preview'],
		},
	}

	delete nodeData.attributes?.props

	return node.type === 'file' ? new File(nodeData) : new Folder(nodeData)
}
