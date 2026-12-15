/**
 * SPDX-FileCopyrightText: 2022-2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Attribute, INodeStatus, NodeData } from '../../lib/node/index.ts'

import { describe, expect, test } from 'vitest'
import { File, Folder, NodeStatus } from '../../lib/node/index.ts'
import { Permission } from '../../lib/permissions.ts'

describe('Node testing', () => {
	test('Remove source ending slash', () => {
		const file = new Folder({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/',
			root: '/files/emma',
			owner: 'emma',
		})
		expect(file.source).toBe('https://cloud.domain.com/remote.php/dav/files/emma/Photos')
	})

	test('Invalid rename', () => {
		const file = new Folder({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/',
			root: '/files/emma',
			owner: 'emma',
		})
		expect(() => file.rename('new/folder')).toThrowError('Invalid basename')
	})
})

describe('FileId attribute', () => {
	test('FileId undefined', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file.fileid).toBeUndefined()
	})

	test('FileId definition', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			id: 1234,
		})
		expect(file.fileid).toBe(1234)
	})

	// Mostly used when a node is unavailable
	test('FileId negative', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			id: -1234,
		})
		expect(file.fileid).toBe(-1234)
	})

	test('FileId attributes no fallback', () => {
		const file = new Folder({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			attributes: {
				fileid: 1234,
			},
		})
		expect(file.fileid).toBeUndefined()
	})
})

describe('Id attribute', () => {
	test('Id undefined', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file.id).toBeUndefined()
	})

	test('id definition', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			id: '1234',
		})
		expect(file.id).toBe('1234')
	})

	test('Legacy id definition', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			id: 1234,
		})
		expect(file.id).toBe('1234')
	})

	test('Legacy failed node id', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			id: -1,
		})
		expect(file.id).toBeUndefined()
	})
})

describe('Mime attribute', () => {
	test('Mime definition', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file.mime).toBe('image/jpeg')
	})

	test('Default mime', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			owner: 'emma',
		})
		expect(file.mime).toBe('application/octet-stream')
	})

	test('Changing mime', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file.mime).toBe('image/jpeg')

		file.mime = 'image/png'
		expect(file.mime).toBe('image/png')
	})

	test('Removing mime', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file.mime).toBe('image/jpeg')

		file.mime = undefined
		expect(file.mime).toBe('application/octet-stream')
	})
})

describe('Mtime attribute', () => {
	test('Mtime definition', () => {
		const mtime = new Date()
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			mtime,
		})
		expect(file.mtime?.toISOString()).toBe(mtime.toISOString())
	})

	test('Mtime manual update', async () => {
		const mtime = new Date()
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			mtime,
		})

		expect(file.mtime?.toISOString()).toBe(mtime.toISOString())

		// Wait for 10ms to ensure mtime is updated
		await new Promise((resolve) => setTimeout(resolve, 10))

		// Update mtime
		file.mtime = new Date()

		// Mtime is updated
		expect(file.mtime?.toISOString()).not.toBe(mtime.toISOString())
	})

	test('Mtime method update', async () => {
		const mtime = new Date()
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			mtime,
		})

		expect(file.mtime?.toISOString()).toBe(mtime.toISOString())

		// Wait for 10ms to ensure mtime is updated
		await new Promise((resolve) => setTimeout(resolve, 10))

		// Update mtime
		file.updateMtime()

		// Mtime is updated
		expect(file.mtime?.toISOString()).not.toBe(mtime.toISOString())
	})
})

describe('Size attribute', () => {
	test('Size definition', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			size: 1234,
		})
		expect(file.size).toBe(1234)
	})

	test('Size update', async () => {
		const mtime = new Date()
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			size: 1234,
			mtime,
		})

		expect(file.size).toBe(1234)
		expect(file.mtime?.toISOString()).toBe(mtime?.toISOString())

		// Wait for 10ms to ensure mtime is updated
		await new Promise((resolve) => setTimeout(resolve, 10))

		// Update size
		file.size = 5678

		// Size and mtime are updated
		expect(file.size).toBe(5678)
		expect(file.mtime?.toISOString()).not.toBe(mtime?.toISOString())
	})
})

describe('Permissions attribute', () => {
	test('Permissions definition', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			permissions: Permission.READ | Permission.UPDATE | Permission.CREATE | Permission.DELETE,
		})
		expect(file.permissions).toBe(15)
	})

	test('Permissions update', async () => {
		const mtime = new Date()
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			permissions: Permission.READ,
			mtime,
		})

		expect(file.permissions).toBe(1)
		expect(file.mtime?.toISOString()).toBe(mtime?.toISOString())

		// Wait for 10ms to ensure mtime is updated
		await new Promise((resolve) => setTimeout(resolve, 10))

		// Update permissions
		file.permissions = Permission.ALL

		// Permissions and mtime are updated
		expect(file.permissions).toBe(31)
		expect(file.mtime?.toISOString()).not.toBe(mtime?.toISOString())
	})
})

describe('Displayname attribute', () => {
	test('Read displayname attribute', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			displayname: 'image.png',
		})
		expect(file.basename).toBe('picture.jpg')
		expect(file.displayname).toBe('image.png')
	})

	test('Fallback displayname attribute', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file.basename).toBe('picture.jpg')
		expect(file.displayname).toBe('picture.jpg')
	})

	test('Set displayname attribute', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file.basename).toBe('picture.jpg')
		expect(file.displayname).toBe('picture.jpg')

		file.displayname = 'image.png'
		expect(file.displayname).toBe('image.png')
	})
})

describe('Sanity checks', () => {
	test('Invalid id', () => {
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			id: true as unknown as number,
		})).toThrowError('Invalid id type of value')
	})

	test('Invalid source', () => {
		expect(() => new File({} as unknown as NodeData)).toThrowError('Missing mandatory source')
		expect(() => new Folder({
			source: 'cloud.domain.com/remote.php/dav/files/emma/Photos',
			root: '/files/emma',
			owner: 'emma',
		})).toThrowError('Invalid source')
		expect(() => new File({
			source: '/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})).toThrowError('Invalid source format, source must be a valid URL')
		expect(() => new File({
			source: 'ftp://remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})).toThrowError('Invalid source format, only http(s) and blob URLs are supported')
		expect(() => new File({
			source: 'blob:ftp://remote.php/550e8400-e29b-41d4-a716-446655440000',
			root: '/',
			mime: 'application/pdf',
			owner: null,
		})).toThrowError('Invalid source format, only http(s) and blob URLs are supported')
	})

	test('Invalid displayname', () => {
		expect(() => new Folder({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos',
			root: '/files/emma',
			displayname: true as unknown as string,
			owner: 'emma',
		})).toThrowError('Invalid displayname type')

		const file = new Folder({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos',
			root: '/files/emma',
			displayname: 'test',
			owner: 'emma',
		})
		expect(() => {
			// @ts-expect-error wrong type error check
			file.displayname = true
		}).toThrowError('Invalid displayname')
	})

	test('Invalid mtime', () => {
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			owner: 'emma',
			mtime: 'invalid' as unknown as Date,
		})).toThrowError('Invalid mtime type')

		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			owner: 'emma',
		})
		expect(() => {
			// @ts-expect-error wrong type error check
			file.mtime = 'invalid'
		}).toThrowError('Invalid mtime type')
	})

	test('Accepts dates when global Date is replaced or from another realm', () => {
		const RealDate = globalThis.Date
		const mtime = new RealDate('2024-01-15T12:00:00.000Z')
		const crtime = new RealDate('2024-01-10T08:00:00.000Z')

		// Simulate a timezone-spoofing extension replacing globalThis.Date
		class SpoofedDate extends RealDate {}
		globalThis.Date = SpoofedDate as unknown as DateConstructor
		try {
			expect(mtime instanceof globalThis.Date).toBe(false)
			const file = new File({
				source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
				root: '/files/emma',
				owner: 'emma',
				mtime,
				crtime,
			})
			expect(file.mtime?.getTime()).toBe(mtime.getTime())
			expect(file.crtime?.getTime()).toBe(crtime.getTime())

			const updated = new RealDate('2024-02-01T00:00:00.000Z')
			file.mtime = updated
			expect(file.mtime?.getTime()).toBe(updated.getTime())
		} finally {
			globalThis.Date = RealDate
		}
	})

	test('Accepts empty and unparsable dates like before', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			owner: 'emma',
			mtime: null as unknown as Date,
			crtime: null as unknown as Date,
		})
		expect(file.mtime).toBeNull()
		expect(file.crtime).toBeNull()

		file.mtime = new Date('not a date')
		expect(Number.isNaN(file.mtime?.getTime())).toBe(true)
	})

	test('Invalid crtime', () => {
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/files/emma',
			crtime: 'invalid' as unknown as Date,
		})).toThrowError('Invalid crtime type')
	})

	test('Invalid mime', () => {
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			mime: 'image',
			owner: 'emma',
			root: '/files/emma',
		})).toThrowError('Missing or invalid mandatory mime')

		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(() => {
			// @ts-expect-error wrong type error check
			file.mime = 1234
		}).toThrowError('Missing or invalid mandatory mime')
		expect(() => {
			file.mime = 'image'
		}).toThrowError('Missing or invalid mandatory mime')
	})

	test('Invalid attributes', () => {
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			attributes: 'test' as unknown as Attribute,
		})).toThrowError('Invalid attributes type')
	})

	test('Invalid permissions', () => {
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			permissions: 324 as unknown as number,
		})).toThrowError('Invalid permissions')
	})

	test('Invalid size', () => {
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			size: 'test' as unknown as number,
		})).toThrowError('Invalid size type')

		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(() => {
			// @ts-expect-error wrong type error check
			file.size = 'test'
		}).toThrowError('Invalid size type')
	})

	test('Invalid owner', () => {
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: true as unknown as string,
		})).toThrowError('Invalid owner')
	})

	test('Invalid root', () => {
		// @ts-expect-error -- mock so we can test missing root
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			mime: 'image/jpeg',
			owner: 'emma',
		})).toThrowError('Missing mandatory root')

		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			mime: 'image/jpeg',
			owner: 'emma',
			// @ts-expect-error -- mock so we can test wrong type
			root: true,
		})).toThrowError('Invalid root type')

		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: 'https://cloud.domain.com/remote.php/dav/',
		})).toThrowError('Root must start with a leading slash')

		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/files/john',
		})).toThrowError('Root must be part of the source')

		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/remote.php/dav/files/emma',
		})).toThrowError('The root must be relative to the service. e.g /files/emma')
	})

	test('Invalid status', () => {
		expect(() => new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			status: 'invalid' as unknown as INodeStatus,
		})).toThrowError('Status must be a valid NodeStatus')

		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			status: NodeStatus.LOCKED,
		})
		expect(() => {
			// @ts-expect-error wrong type error check
			file.status = 'invalid'
		}).toThrowError('Status must be a valid NodeStatus')
	})
})

describe('Dav service detection', () => {
	test('Known dav services', () => {
		const file1 = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file1.isDavResource).toBe(true)

		const file2 = new File({
			source: 'https://cloud.domain.com/remote.php/webdav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file2.isDavResource).toBe(true)

		const file3 = new File({
			source: 'https://cloud.domain.com/public.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file3.isDavResource).toBe(true)

		const file4 = new File({
			source: 'https://cloud.domain.com/public.php/webdav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file4.isDavResource).toBe(true)
	})

	test('Custom dav service', () => {
		const file1 = new File({
			source: 'https://cloud.domain.com/test.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		}, /test\.php\/dav/)
		expect(file1.isDavResource).toBe(true)

		const file2 = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		}, /test\.php\/dav/)
		expect(file2.isDavResource).toBe(false)
	})
})

describe('Permissions handling', () => {
	test('Default permissions', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file.permissions).toBe(0)
	})

	test('Custom permissions', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			permissions: Permission.READ | Permission.UPDATE | Permission.CREATE | Permission.DELETE | Permission.SHARE,
		})
		expect(file.permissions).toBe(31)
	})
})

describe('Root and paths detection', () => {
	test('Provided root dav service', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/files/emma',
		})
		expect(file.root).toBe('/files/emma')
		expect(file.dirname).toBe('/Photos')
	})

	test('Root with public webdav endpoint', () => {
		const file = new File({
			source: 'https://cloud.domain.com/public.php/webdav/Photos/picture.jpg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/',
		})
		expect(file.root).toBe('/')
		expect(file.dirname).toBe('/Photos')
		expect(file.path).toBe('/Photos/picture.jpg')
	})

	test('Root with ending slash is removed', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/files/emma/',
		})
		expect(file.root).toBe('/files/emma')
		expect(file.dirname).toBe('/Photos')
		expect(file.path).toBe('/Photos/picture.jpg')
	})

	test('Root and source are the same', () => {
		const folder = new Folder({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma',
			owner: 'emma',
			root: '/files/emma',
		})
		expect(folder.root).toBe('/files/emma')
		expect(folder.dirname).toBe('/')
		expect(folder.path).toBe('/')
	})

	test('Source contains a similar root path', () => {
		const folder = new Folder({
			source: 'https://domain.com/remote.php/dav/files/emma/files/emma',
			owner: 'emma',
			root: '/files/emma',
		})
		expect(folder.root).toBe('/files/emma')
		expect(folder.dirname).toBe('/files')
		expect(folder.path).toBe('/files/emma')

		const file = new File({
			source: 'https://domain.com/remote.php/dav/files/emma/files/emma.jpeg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/files/emma',
		})
		expect(file.root).toBe('/files/emma')
		expect(file.dirname).toBe('/files')
		expect(file.path).toBe('/files/emma.jpeg')
	})
})

describe('Move and rename of a node', () => {
	test('Move updates the basename', () => {
		const file = new File({
			source: 'https://cloud.example.com/dav/files/images/emma.jpeg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/dav',
		})

		expect(file.basename).toBe('emma.jpeg')
		file.move('https://cloud.example.com/dav/files/images/jane.jpeg')
		expect(file.basename).toBe('jane.jpeg')
	})

	test('Move updates the path', () => {
		const file = new File({
			source: 'https://cloud.example.com/dav/files/images/emma.jpeg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/dav',
		})

		expect(file.path).toBe('/files/images/emma.jpeg')
		file.move('https://cloud.example.com/dav/files/pictures/emma.jpeg')
		expect(file.path).toBe('/files/pictures/emma.jpeg')
	})

	test('Rename and move update the path and dirname', () => {
		const file = new File({
			source: 'https://cloud.example.com/remote.php/dav/files/emma/images/emma.jpeg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/files/emma',
		})

		expect(file.path).toBe('/images/emma.jpeg')
		expect(file.dirname).toBe('/images')

		file.rename('jane.jpeg')
		expect(file.path).toBe('/images/jane.jpeg')
		expect(file.dirname).toBe('/images')

		file.move('https://cloud.example.com/remote.php/dav/files/emma/pictures/2024/jane.jpeg')
		expect(file.path).toBe('/pictures/2024/jane.jpeg')
		expect(file.dirname).toBe('/pictures/2024')
	})

	test('Move updates the fallback displayname', () => {
		const file = new File({
			source: 'https://cloud.example.com/dav/files/images/emma.jpeg',
			displayname: 'emma.jpeg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/dav',
		})

		expect(file.path).toBe('/files/images/emma.jpeg')
		expect(file.displayname).toBe('emma.jpeg')
		file.move('https://cloud.example.com/dav/files/pictures/jane.jpeg')
		expect(file.path).toBe('/files/pictures/jane.jpeg')
		expect(file.displayname).toBe('jane.jpeg')
	})

	test('Move does not updates custom displayname', () => {
		const file = new File({
			source: 'https://cloud.example.com/dav/files/images/emma.jpeg',
			mime: 'image/jpeg',
			owner: 'emma',
			root: '/dav',
			displayname: 'profile.jpeg',
		})

		expect(file.path).toBe('/files/images/emma.jpeg')
		expect(file.displayname).toBe('profile.jpeg')
		file.move('https://cloud.example.com/dav/files/pictures/jane.jpeg')
		expect(file.path).toBe('/files/pictures/jane.jpeg')
		expect(file.displayname).toBe('profile.jpeg')
	})
})

describe('Undefined properties are allowed', () => {
	test('File', () => {
		expect(() => new File({
			source: 'https://domain.com/files/images/emma.jpeg',
			root: '/files',
			owner: 'emma',
			id: undefined,
			mtime: undefined,
			crtime: undefined,
			// Mime is optional for folders only
			mime: 'image/jpeg',
			size: undefined,
			permissions: undefined,
			attributes: undefined,
		})).not.toThrow()
	})

	test('Folder', () => {
		expect(() => new Folder({
			source: 'https://domain.com/files/images/',
			root: '/files',
			owner: 'emma',
			id: undefined,
			mtime: undefined,
			crtime: undefined,
			mime: undefined,
			size: undefined,
			permissions: undefined,
			attributes: undefined,
		})).not.toThrow()
	})
})

describe('Encoded source is handled properly', () => {
	test('File with special characters', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/em ma!/Photos~⛰️ shot of a $[big} mountain/really #1\'s.md',
			owner: 'em ma!',
			id: 123456,
			mime: 'image/jpeg',
			root: '/files/em ma!',
		})

		expect(file.encodedSource).toBe('https://cloud.domain.com/remote.php/dav/files/em%20ma!/Photos~%E2%9B%B0%EF%B8%8F%20shot%20of%20a%20%24%5Bbig%7D%20mountain/really%20%231\'s.md')
		expect(file.path).toBe('/Photos~⛰️ shot of a $[big} mountain/really #1\'s.md')
		expect(file.basename).toBe('really #1\'s.md')
	})

	test('Folder with question mark', () => {
		const folder = new Folder({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma?/Photos?',
			owner: 'emma?',
			root: '/files/emma?',
		})

		expect(folder.encodedSource).toBe('https://cloud.domain.com/remote.php/dav/files/emma%3F/Photos%3F')
		expect(folder.path).toBe('/Photos?')
		expect(folder.basename).toBe('Photos?')
	})

	test('Folder with percent characters', () => {
		const folder = new Folder({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma%/Ph%otos/rea%lly%',
			owner: 'emma%',
			root: '/files/emma%',
		})

		expect(folder.encodedSource).toBe('https://cloud.domain.com/remote.php/dav/files/emma%25/Ph%25otos/rea%25lly%25')
		expect(folder.path).toBe('/Ph%otos/rea%lly%')
		expect(folder.basename).toBe('rea%lly%')
	})

	test('Unicode combining marks', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/cre\u0301me',
			owner: 'emma',
			root: '/files/emma',
		})

		expect(file.encodedSource).toBe('https://cloud.domain.com/remote.php/dav/files/emma/cre%CC%81me')
		expect(file.path).toBe('/créme')
		expect(file.basename).toBe('créme')
	})

	test('Plus signs in filename', () => {
		const folder = new Folder({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/My+Folder/fi+le+.txt',
			owner: 'emma',
			root: '/files/emma',
		})

		expect(folder.encodedSource).toBe('https://cloud.domain.com/remote.php/dav/files/emma/My%2BFolder/fi%2Ble%2B.txt')
		expect(folder.path).toBe('/My+Folder/fi+le+.txt')
		expect(folder.basename).toBe('fi+le+.txt')
	})
})

describe('Status handling', () => {
	test('Update status', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
		})
		expect(file.status).toBeUndefined()

		file.status = NodeStatus.LOCKED
		expect(file.status).toBe(NodeStatus.LOCKED)
	})

	test('Clear status', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			status: NodeStatus.LOCKED,
		})
		expect(file.status).toBe(NodeStatus.LOCKED)

		file.status = undefined
		expect(file.status).toBeUndefined()
	})
})

describe('Attributes update', () => {
	test('Update attributes', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			attributes: {
				etag: '1234',
				'owner-display-name': 'Admin',
				'owner-id': 'admin',
			},
		})

		expect(file.attributes?.etag).toBe('1234')
		expect(file.attributes?.['owner-display-name']).toBe('Admin')
		expect(file.attributes?.['owner-id']).toBe('admin')

		file.update({
			etag: '5678',
			'owner-display-name': undefined,
			'owner-id': undefined,
		})

		expect(file.attributes?.etag).toBe('5678')
		expect(file.attributes?.['owner-display-name']).toBeUndefined()
		expect(file.attributes?.['owner-id']).toBeUndefined()
	})

	test('Update attributes with protected getters', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			size: 9999,
			attributes: {
				etag: '1234',
				size: 9999,
			},
		})

		file.update({
			etag: '5678',
			owner: 'admin',
			fileid: 1234,
			size: undefined,
		})

		expect(file.attributes?.etag).toBe('5678')
		expect(file?.size).toBe(9999)
		expect(file?.owner).toBe('emma')
		expect(file?.fileid).toBeUndefined()
	})

	test('Changing a protected attributes is not possible', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			attributes: {
				etag: '1234',
			},
		})

		// We can not update the owner
		expect(() => {
			// @ts-expect-error owner is a read-only property
			file.owner = 'admin'
		}).toThrowError()
		// The owner is still the original one
		expect(file?.owner).toBe('emma')
	})

	test('Protected getters passed as attributes to the constructor are ignored', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			size: 9999,
			attributes: {
				etag: '1234',
				basename: 'other.jpg',
				displayname: 'Other',
				mime: 'text/plain',
				size: 1,
				permissions: Permission.ALL,
				fileid: 42,
			},
		})

		expect(Object.keys(file.attributes)).toEqual(['etag'])
		expect(file.basename).toBe('picture.jpg')
		expect(file.displayname).toBe('picture.jpg')
		expect(file.mime).toBe('image/jpeg')
		expect(file.size).toBe(9999)
		expect(file.permissions).toBe(Permission.NONE)
		expect(file.fileid).toBeUndefined()
	})

	test('Protected getters cannot be set or deleted through the attributes', () => {
		const file = new File({
			source: 'https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg',
			root: '/files/emma',
			mime: 'image/jpeg',
			owner: 'emma',
			attributes: {
				etag: '1234',
			},
		})

		expect(() => {
			file.attributes.size = 1
		}).toThrowError(TypeError)
		expect(() => {
			delete file.attributes.basename
		}).toThrowError(TypeError)
		expect(Object.keys(file.attributes)).toEqual(['etag'])

		file.attributes.favorite = 1
		delete file.attributes.etag
		expect(file.attributes).toEqual({ favorite: 1 })
	})
})

// Bytes the page holds, such as a mail converted to a PDF in the browser
describe('Blob source', () => {
	const source = 'blob:https://cloud.domain.com/550e8400-e29b-41d4-a716-446655440000'
	const file = new File({
		source,
		root: '/',
		displayname: 'invoice.eml',
		mime: 'application/pdf',
		owner: null,
	})

	test('is kept as it is', () => {
		expect(file.source).toBe(source)
		expect(file.encodedSource).toBe(source)
	})

	test('has its UUID as its name and its path', () => {
		expect(file.basename).toBe('550e8400-e29b-41d4-a716-446655440000')
		expect(file.displayname).toBe('invoice.eml')
		expect(file.path).toBe('/550e8400-e29b-41d4-a716-446655440000')
		expect(file.dirname).toBe('/')
		expect(file.isDavResource).toBe(false)
	})

	test('is readable when the page says nothing', () => {
		expect(file.permissions).toBe(Permission.READ)
	})

	// A remote resource is read only, but a file the page made is its own
	test('keeps the permissions the page gives it', () => {
		const editable = new File({
			source,
			root: '/',
			mime: 'image/jpeg',
			owner: null,
			permissions: Permission.READ | Permission.WRITE,
		})
		expect(editable.permissions).toBe(Permission.READ | Permission.WRITE)

		editable.permissions = Permission.READ
		expect(editable.permissions).toBe(Permission.READ)
	})
})
