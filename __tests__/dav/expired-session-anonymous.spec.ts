/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { expect, test, vi } from 'vitest'
import { getPatcher } from 'webdav'
import { getClient } from '../../lib/dav/index.ts'

vi.hoisted(() => {
	delete document.head.dataset.user
	window._oc_webroot = ''
})

test('does not reload on a 401 without a logged-in user', async () => {
	const reload = vi.fn()
	// @ts-expect-error only what the client uses
	window.OC = { reload }
	window.sessionStorage.clear()
	getClient()
	vi.spyOn(window, 'fetch').mockResolvedValue(new Response('', { status: 401 }))

	await getPatcher().execute('fetch', `${window.location.origin}/remote.php/dav/files/test/`, { method: 'PROPFIND', headers: {} })

	expect(reload).not.toHaveBeenCalled()
})
