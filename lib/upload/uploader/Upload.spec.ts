/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type PQueue from 'p-queue'

import { describe, expect, it, vi } from 'vitest'
import { Upload, UploadStatus } from './Upload.ts'

class TestUpload extends Upload {
	public source: string = '/destination/file.txt'

	constructor() {
		super({})
	}

	public async start(queue: PQueue): Promise<void> {
		queue.add(() => Promise.resolve())
	}
}

describe('Upload', () => {
	it('cancels an upload', () => {
		const a = new TestUpload()
		expect(a.signal.aborted).toBe(false)
		a.cancel()
		expect(a.signal.aborted).toBe(true)
	})

	it('rebases an upload', () => {
		const a = new TestUpload()
		a.rebase('/other/renamed.txt')
		expect(a.source).toBe('/other/renamed.txt')
	})

	it('reports the changes of its bytes and status', () => {
		const a = new TestUpload()
		const onChange = vi.fn()
		a.onChange = onChange

		a.totalBytes = 100
		a.uploadedBytes = 40
		a.uploadedBytes = 10
		a.status = UploadStatus.UPLOADING
		a.status = UploadStatus.CANCELLED
		a.status = UploadStatus.FAILED
		a.status = UploadStatus.UPLOADING
		expect(onChange.mock.calls).toEqual([
			[100, 0, 0],
			[0, 41, 0],
			[0, -30, 0],
			[0, 0, 0],
			[0, 0, -1],
			[0, 0, 0],
			[0, 0, 1],
		])
		expect(a.totalBytes).toBe(100)
		expect(a.uploadedBytes).toBe(10)
		expect(a.status).toBe(UploadStatus.UPLOADING)
	})
})
