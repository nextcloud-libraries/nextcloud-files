/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { getPatcher } from 'webdav'
import { getClient } from '../../lib/dav/index.ts'
import { setPublicShare } from '../helpers.ts'

vi.hoisted(() => {
	document.head.dataset.user = 'test'
	window._oc_webroot = ''
})

const davURL = `${window.location.origin}/remote.php/dav/files/test/`
const reload = vi.fn()

/**
 * Send a request through the fetch patch of the webdav clients
 *
 * @param url - The requested URL
 * @param headers - The request headers
 */
function request(url = davURL, headers: Record<string, string> = {}): Promise<Response> {
	return getPatcher().execute('fetch', url, { method: 'PROPFIND', headers })
}

/**
 * Answer every request with this status
 *
 * @param status - The response status
 */
function respondWith(status: number): void {
	vi.spyOn(window, 'fetch').mockImplementation(async () => new Response('the body', { status }))
}

describe('expired user session', () => {
	beforeEach(() => {
		window.sessionStorage.clear()
		// @ts-expect-error only what the client uses
		window.OC = { reload }
		setPublicShare(undefined)
		getClient()
	})

	afterEach(() => {
		vi.restoreAllMocks()
		reload.mockClear()
	})

	test('reloads the page on a 401 for a logged-in user', async () => {
		respondWith(401)
		await request()
		expect(reload).toHaveBeenCalledOnce()
	})

	test('does not reload on a public share', async () => {
		setPublicShare('token-1234')
		respondWith(401)
		await request()
		expect(reload).not.toHaveBeenCalled()
	})

	test('does not reload twice within the loop guard delay', async () => {
		respondWith(401)
		await request()
		await request()
		expect(reload).toHaveBeenCalledOnce()
	})

	test('does not reload for another server', async () => {
		respondWith(401)
		await request('https://other.example/remote.php/dav/files/test/')
		expect(reload).not.toHaveBeenCalled()
	})

	test('does not reload for a client that opted out', async () => {
		const client = getClient(undefined, {}, { reloadExpiredSession: false })
		respondWith(401)
		await expect(client.customRequest('/files/test/', { method: 'PROPFIND' })).rejects.toThrow()
		expect(reload).not.toHaveBeenCalled()
		// The marker stays between the client and the fetch patch
		const [, options] = vi.mocked(window.fetch).mock.calls[0]!
		expect(Object.keys(options!.headers as Record<string, string>)).not.toContain('X-NC-Files-Ignore-Expired-Session')
	})

	test('reloads for a client that did not opt out', async () => {
		const client = getClient()
		respondWith(401)
		await expect(client.customRequest('/files/test/', { method: 'PROPFIND' })).rejects.toThrow()
		expect(reload).toHaveBeenCalledOnce()
	})

	test.each([200, 207, 403, 404, 500])('passes a %i through', async (status) => {
		respondWith(status)
		const response = await request()
		expect(response.status).toBe(status)
		expect(reload).not.toHaveBeenCalled()
	})

	test('keeps the body readable', async () => {
		respondWith(401)
		const response = await request()
		expect(await response.text()).toBe('the body')
	})
})
