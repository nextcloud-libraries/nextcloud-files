/**
 * SPDX-FileCopyrightText: 2023-2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { FileStat, WebDAVClient } from 'webdav'

import { setRequestToken } from '@nextcloud/auth'
import { afterEach, describe, expect, test, vi } from 'vitest'
import {
	defaultRemoteURL,
	defaultRootPath,
	getClient,
	getFavoriteNodes,
	getFavoritesReport,
	resultToNode,
} from '../../lib/dav/index.ts'
import { File, Folder, NodeStatus } from '../../lib/index.ts'
import FAVORITES_INNER_RESPONSE from '../fixtures/favorites-inner-response.json' with { type: 'json' }
import FAVORITES_RESPONSE from '../fixtures/favorites-response.json' with { type: 'json' }

// The DAV root path and remote URL are computed on import from the current user and the webroot
vi.hoisted(() => {
	document.head.dataset.user = 'test'
	window._oc_webroot = ''
})

/** The remote URL of the server the tests run on */
const remoteURL = `${window.location.origin}/remote.php/dav`

describe('DAV functions', () => {
	test('root path is correct', () => {
		expect(defaultRootPath).toBe('/files/test')
	})

	test('remote url is correct', () => {
		expect(defaultRemoteURL).toBe(remoteURL)
	})
})

describe('getClient', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	/**
	 * Perform a request with the client and return the headers sent
	 *
	 * @param client The WebDAV client
	 */
	async function getRequestHeaders(client: WebDAVClient): Promise<Record<string, string>> {
		const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValue(new Response('content'))
		await client.getFileContents('/file.txt', { format: 'text' })
		const headers = fetchSpy.mock.lastCall![1]!.headers as Record<string, string>
		fetchSpy.mockRestore()
		return headers
	}

	test('sends the request token and custom headers', async () => {
		setRequestToken('initial-token')
		const client = getClient(remoteURL, { 'X-Custom': 'custom' })

		const headers = await getRequestHeaders(client)
		expect(headers.requesttoken).toBe('initial-token')
		expect(headers['X-Requested-With']).toBe('XMLHttpRequest')
		expect(headers['X-Custom']).toBe('custom')
	})

	test('sends the updated request token after a token update', async () => {
		setRequestToken('initial-token')
		const client = getClient(remoteURL, { 'X-Custom': 'custom' })
		const otherClient = getClient()

		setRequestToken('updated-token')

		const headers = await getRequestHeaders(client)
		expect(headers.requesttoken).toBe('updated-token')
		expect(headers['X-Requested-With']).toBe('XMLHttpRequest')
		expect(headers['X-Custom']).toBe('custom')
		expect((await getRequestHeaders(otherClient)).requesttoken).toBe('updated-token')
	})

	test('keeps headers set on the client after a token update', async () => {
		const client = getClient()
		client.setHeaders({ ...client.getHeaders(), 'X-Later': 'later' })

		setRequestToken('another-token')

		const headers = await getRequestHeaders(client)
		expect(headers.requesttoken).toBe('another-token')
		expect(headers['X-Later']).toBe('later')
	})

	test('does not register a token observer per client', () => {
		getClient()
		const bus = (window as unknown as { _nc_event_bus: { handlers: Map<string, unknown[]> } })._nc_event_bus
		const observers = bus.handlers.get('csrf-token-update')?.length ?? 0

		for (let i = 0; i < 10; i++) {
			getClient()
		}

		expect(bus.handlers.get('csrf-token-update')?.length ?? 0).toBe(observers)
	})
})

describe('resultToNode', () => {
	/* Result of:
	getClient().getDirectoryContents(`${defaultRootPath}${path}`, { details: true })
	 */
	const result: FileStat = {
		filename: '/files/test/New folder/Neue Textdatei.md',
		basename: 'Neue Textdatei.md',
		lastmod: 'Tue, 25 Jul 2023 12:29:34 GMT',
		size: 123,
		type: 'file',
		etag: '7a27142de0a62ed27a7293dbc16e93bc',
		mime: 'text/markdown',
		props: {
			resourcetype: { collection: false },
			displayname: 'New File',
			getcontentlength: '123',
			getcontenttype: 'text/markdown',
			getetag: '"7a27142de0a62ed27a7293dbc16e93bc"',
			getlastmodified: 'Tue, 25 Jul 2023 12:29:34 GMT',
		},
	}

	test('path does not contain root', () => {
		const node = resultToNode(result)
		expect(node.basename).toBe(result.basename)
		expect(node.displayname).toBe(result.props!.displayname)
		expect(node.extension).toBe('.md')
		expect(node.source).toBe(`${remoteURL}/files/test/New folder/Neue Textdatei.md`)
		expect(node.root).toBe(defaultRootPath)
		expect(node.path).toBe('/New folder/Neue Textdatei.md')
		expect(node.dirname).toBe('/New folder')
		expect(node.size).toBe(123)
		expect(node.mtime?.getTime()).toBe(Date.parse(result.lastmod))
		expect(node.mime).toBe(result.mime)
	})

	test('has correct root set', () => {
		const remoteResult = { ...result, filename: '/root/New folder/Neue Textdatei.md' }
		const node = resultToNode(remoteResult, '/root')
		expect(node.basename).toBe(remoteResult.basename)
		expect(node.extension).toBe('.md')
		expect(node.root).toBe('/root')
		expect(node.source).toBe(`${remoteURL}/root/New folder/Neue Textdatei.md`)
		expect(node.path).toBe('/New folder/Neue Textdatei.md')
		expect(node.dirname).toBe('/New folder')
	})

	test('has correct remote path set', () => {
		const remoteResult = { ...result, filename: '/root/New folder/Neue Textdatei.md' }
		const node = resultToNode(remoteResult, '/root', 'http://example.com/dav')
		expect(node.basename).toBe(remoteResult.basename)
		expect(node.extension).toBe('.md')
		expect(node.source).toBe('http://example.com/dav/root/New folder/Neue Textdatei.md')
		expect(node.path).toBe('/New folder/Neue Textdatei.md')
		expect(node.dirname).toBe('/New folder')
	})

	test('has correct displayname set', () => {
		const remoteResult = { ...result, filename: '/root/New folder/Neue Textdatei.md' }
		const node = resultToNode(remoteResult, '/root', 'http://example.com/dav')
		expect(node.basename).toBe(remoteResult.basename)
		expect(node.displayname).toBe(remoteResult.props!.displayname)
	})

	// If owner-id is set, it will be used as owner instead of the current user
	test('has correct owner set', () => {
		const remoteResult = { ...result, filename: '/root/New folder/Neue Textdatei.md' }
		remoteResult.props = { ...remoteResult.props, ...{ 'owner-id': 'user1' } } as FileStat['props']
		const node = resultToNode(remoteResult, '/root', 'http://example.com/remote.php/dav')

		expect(node.isDavResource).toBe(true)
		expect(node.owner).toBe('user1')
	})

	test('has correct owner set if number', () => {
		const remoteResult = { ...result, filename: '/root/New folder/Neue Textdatei.md' }
		remoteResult.props = { ...remoteResult.props, ...{ 'owner-id': 123456789 } } as FileStat['props']
		const node = resultToNode(remoteResult, '/root', 'http://example.com/remote.php/dav')

		expect(node.isDavResource).toBe(true)
		expect(node.owner).toBe('123456789')
	})

	test('has correct owner set if not set on node', () => {
		const remoteResult = { ...result, filename: '/root/New folder/Neue Textdatei.md' }
		const node = resultToNode(remoteResult, '/root', 'http://example.com/remote.php/dav')

		expect(node.isDavResource).toBe(true)
		// falls back to the current user
		expect(node.owner).toBe('test')
	})

	test('by default no status is set', () => {
		const remoteResult = { ...result }
		remoteResult.props!.fileid = 1
		const node = resultToNode(remoteResult)
		expect(node.status).toBeUndefined()
	})

	test('sets node status on invalid fileid', () => {
		const remoteResult = { ...result }
		remoteResult.props!.fileid = -1
		const node = resultToNode(remoteResult)
		expect(node.status).toBe(NodeStatus.FAILED)
	})

	test('Ignore invalid times', () => {
		// Invalid dates
		const remoteResult = { ...result }
		remoteResult.lastmod = 'invalid'
		remoteResult.props!.creationdate = 'invalid'
		const node = resultToNode(remoteResult)
		expect(node.mtime).toBeUndefined()
		expect(node.crtime).toBeUndefined()

		// Zero dates
		remoteResult.lastmod = 'Thu, 01 Jan 1970 00:00:00 GMT'
		remoteResult.props!.creationdate = 'Thu, 01 Jan 1970 00:00:00 GMT'
		const node2 = resultToNode(remoteResult)
		expect(node2.mtime).toBeUndefined()
		expect(node2.crtime).toBeUndefined()
	})

	test('source strips remote URL path from filename (search result)', () => {
		const searchResult: FileStat = {
			...result,
			filename: '/remote.php/dav/files/test/New folder/Neue Textdatei.md',
		}
		const node = resultToNode(searchResult)
		expect(node.source).toBe(`${remoteURL}/files/test/New folder/Neue Textdatei.md`)
	})

	test('source strips remote URL path from filename (search result) with custom remote URL and non-empty root path', () => {
		const searchResult: FileStat = {
			...result,
			filename: '/root-base/remote.php/dav/files/test/New folder/Neue Textdatei.md',
		}
		const node = resultToNode(searchResult, '/files/test', 'http://example.com/root-base/remote.php/dav')
		expect(node.source).toBe('http://example.com/root-base/remote.php/dav/files/test/New folder/Neue Textdatei.md')
	})

	test('source strips remote URL path from filename (search result) with getRootURL used as remote URL', () => {
		/*
		 * This is not a valid resultToNode usage because getRootURL is not a valid remote URL.
		 * However, it was used in several places with SEARCH result as a workaround for the SEARCH request filename format.
		 */
		const searchResult: FileStat = {
			...result,
			filename: '/root-base/remote.php/dav/files/test/New folder/Neue Textdatei.md',
		}
		const node = resultToNode(searchResult, '/files/test', 'http://example.com/root-base')
		expect(node.source).toBe('http://example.com/root-base/remote.php/dav/files/test/New folder/Neue Textdatei.md')
	})
})

describe('DAV requests', () => {
	test('request all favorite files', async () => {
		// Mock the WebDAV client
		const client = {

			getDirectoryContents: vi.fn((path: string, options: any) => {
				if (options?.details) {
					return {
						data: FAVORITES_RESPONSE,
					}
				}
				return FAVORITES_RESPONSE
			}),
		}

		// Get the favorite nodes
		const nodes = await getFavoriteNodes({ client: client as unknown as WebDAVClient })

		// Check client was called correctly
		expect(client.getDirectoryContents).toBeCalled()
		expect(client.getDirectoryContents.mock.lastCall?.at(0)).toBe(`${defaultRootPath}/`)
		expect(client.getDirectoryContents.mock.lastCall?.at(1)?.data).toBe(getFavoritesReport())
		expect(client.getDirectoryContents.mock.lastCall?.at(1)?.headers?.method).toBe('REPORT')

		// Check for correct output
		expect(nodes.length).toBe(2)
		expect(nodes[0] instanceof Folder).toBe(true)
		expect(nodes[0].basename).toBe('Neuer Ordner')
		expect(nodes[0].mtime?.getTime()).toBe(Date.parse('Mon, 24 Jul 2023 16:30:44 GMT'))
		expect(nodes[1] instanceof File).toBe(true)
	})

	test('request inner favorites', async () => {
		// Mock the WebDAV client
		const client = {

			getDirectoryContents: vi.fn((path: string, options: any) => {
				if (options?.details) {
					return {
						data: FAVORITES_INNER_RESPONSE,
					}
				}
				return FAVORITES_INNER_RESPONSE
			}),
		}

		// Get the favorite nodes
		const nodes = await getFavoriteNodes({ client: client as unknown as WebDAVClient, path: '/Neuer Ordner' })

		// Check client was called correctly
		expect(client.getDirectoryContents).toBeCalled()
		expect(client.getDirectoryContents.mock.lastCall?.at(0)).toBe(`${defaultRootPath}/Neuer Ordner`)
		expect(client.getDirectoryContents.mock.lastCall?.at(1)?.data).toBe(getFavoritesReport())
		expect(client.getDirectoryContents.mock.lastCall?.at(1)?.headers?.method).toBe('REPORT')

		// There are no inner nodes
		expect(nodes.length).toBe(0)
	})
})
