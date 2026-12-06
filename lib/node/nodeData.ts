/**
 * SPDX-FileCopyrightText: 2022 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { join } from '@nextcloud/paths'
import { Permission } from '../permissions.ts'

export const NodeStatus = Object.freeze({
	/** This is a new node and it doesn't exists on the filesystem yet */
	NEW: 'new',
	/** This node has failed and is unavailable  */
	FAILED: 'failed',
	/** This node is currently loading or have an operation in progress */
	LOADING: 'loading',
	/** This node is locked and cannot be modified */
	LOCKED: 'locked',
})

export type INodeStatus = typeof NodeStatus[keyof typeof NodeStatus]

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Attribute { [key: string]: any }

export interface NodeData {
	/**
	 * URL to the resource.
	 * e.g. https://cloud.domain.com/remote.php/dav/files/emma/Photos/picture.jpg
	 * or https://domain.com/Photos/picture.jpg
	 */
	source: string

	/**
	 * The absolute root of the home relative to the service.
	 * It is highly recommended to provide that information.
	 * e.g. /files/emma
	 */
	root: string

	/**
	 * Unique ID
	 *
	 * This is usually the file id from the backend where this would be a number.
	 * For some type of nodes this is already a snowflake id and thus as string.
	 *
	 * Note: Passing a number is deprecated.
	 */
	id?: number | string

	/** Last modified time */
	mtime?: Date

	/** Creation time */
	crtime?: Date

	/** The mime type Optional for folders only */
	mime?: string

	/** The node size type */
	size?: number

	/**
	 * The node permissions.
	 *
	 * A binary mask of `Permission` values.
	 *
	 * @see Permission
	 */
	permissions?: number

	/** The owner  UID of this node */
	owner: string | null

	/** Optional the displayname of this node */
	displayname?: string

	/** The node attributes */
	attributes?: Attribute

	/** The node status */
	status?: INodeStatus
}

/**
 * Check if a node source is from a specific DAV service
 *
 * @param source The source to check
 * @param davService Pattern to check if source is DAV resource
 */
export function isDavResource(source: string, davService: RegExp): boolean {
	return source.match(davService) !== null
}

function isDateValue(value: unknown): value is Date {
	return Object.prototype.toString.call(value) === '[object Date]'
		&& !Number.isNaN(Date.prototype.getTime.call(value))
}

/**
 * Validate Node construct data
 *
 * @param data The node data
 * @param davService Pattern to check if source is DAV ressource
 */
export function validateData(data: NodeData, davService: RegExp) {
	if (data.id && typeof data.id !== 'number' && typeof data.id !== 'string') {
		throw new Error('Invalid id type of value')
	}

	if (!data.source) {
		throw new Error('Missing mandatory source')
	}

	try {
		new URL(data.source)
	} catch {
		throw new Error('Invalid source format, source must be a valid URL')
	}

	// A blob URL stands for bytes the page holds, such as a file converted in
	// the browser, and carries the origin of the page that made it
	if (!data.source.startsWith('http') && !data.source.startsWith('blob:http')) {
		throw new Error('Invalid source format, only http(s) and blob URLs are supported')
	}

	if (!data.root) {
		throw new Error('Missing mandatory root')
	}

	if (typeof data.root !== 'string') {
		throw new Error('Invalid root type')
	}

	if (!data.root.startsWith('/')) {
		throw new Error('Root must start with a leading slash')
	}

	if (!data.source.includes(data.root)) {
		throw new Error('Root must be part of the source')
	}

	if (isDavResource(data.source, davService)) {
		const service = data.source.match(davService)![0]
		if (!data.source.includes(join(service, data.root))) {
			throw new Error('The root must be relative to the service. e.g /files/emma')
		}
	}

	if (data.displayname && typeof data.displayname !== 'string') {
		throw new Error('Invalid displayname type')
	}

	if (data.mtime !== undefined) {
		if (!isDateValue(data.mtime)) {
			throw new Error('Invalid mtime type')
		}
		data.mtime = new Date(Date.prototype.getTime.call(data.mtime))
	}

	if (data.crtime !== undefined) {
		if (!isDateValue(data.crtime)) {
			throw new Error('Invalid crtime type')
		}
		data.crtime = new Date(Date.prototype.getTime.call(data.crtime))
	}

	if (!data.mime || typeof data.mime !== 'string'
		|| !data.mime.match(/^[-\w.]+\/[-+\w.]+$/gi)) {
		throw new Error('Missing or invalid mandatory mime')
	}

	// Allow size to be 0
	if ('size' in data && typeof data.size !== 'number' && data.size !== undefined) {
		throw new Error('Invalid size type')
	}

	// Allow permissions to be 0
	if ('permissions' in data
		&& data.permissions !== undefined
		&& !(typeof data.permissions === 'number'
			&& data.permissions >= Permission.NONE
			&& data.permissions <= Permission.ALL
		)) {
		throw new Error('Invalid permissions')
	}

	if (data.owner
		&& data.owner !== null
		&& typeof data.owner !== 'string') {
		throw new Error('Invalid owner type')
	}

	if (data.attributes && typeof data.attributes !== 'object') {
		throw new Error('Invalid attributes type')
	}

	if (data.status && !Object.values(NodeStatus).includes(data.status)) {
		throw new Error('Status must be a valid NodeStatus')
	}
}

/**
 * In case we try to create a node from deserialized data,
 * we need to fix date types.
 *
 * @param data The internal node data
 */
export function fixDates(data: NodeData) {
	if (data.mtime && typeof data.mtime === 'string') {
		if (!isNaN(Date.parse(data.mtime))
			&& JSON.stringify(new Date(data.mtime)) === JSON.stringify(data.mtime)) {
			data.mtime = new Date(data.mtime)
		}
	}

	if (data.crtime && typeof data.crtime === 'string') {
		if (!isNaN(Date.parse(data.crtime))
			&& JSON.stringify(new Date(data.crtime)) === JSON.stringify(data.crtime)) {
			data.crtime = new Date(data.crtime)
		}
	}
}

/**
 * Fix a RegExp pattern from string or RegExp to RegExp
 *
 * @param pattern The pattern as string or RegExp
 */
export function fixRegExp(pattern: string | RegExp): RegExp {
	if (pattern instanceof RegExp) {
		return pattern
	}

	// Extract the pattern and flags if it's a string
	// Pulled from https://www.npmjs.com/package/regex-parser
	const matches = pattern.match(/(\/?)(.+)\1([a-z]*)/i)

	// If there's no match, throw an error
	if (!matches) {
		throw new Error('Invalid regular expression format.')
	}

	// Filter valid flags: 'g', 'i', 'm', 's', 'u', and 'y'
	const validFlags = Array.from(new Set(matches[3]))
		.filter((flag) => 'gimsuy'.includes(flag))
		.join('')

	// Create the regular expression
	return new RegExp(matches[2], validFlags)
}
