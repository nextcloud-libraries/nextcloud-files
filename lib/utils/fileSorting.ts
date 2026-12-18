/*
 * SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { INode } from '../node/node.ts'
import type { SortingOrder } from './sorting.ts'

import { FileType } from '../node/fileType.ts'
import { orderBy } from './sorting.ts'

export const FilesSortingMode = Object.freeze({
	Name: 'basename',
	Modified: 'mtime',
	Size: 'size',
})

export type TFilesSortingMode = typeof FilesSortingMode[keyof typeof FilesSortingMode]

export interface FilesSortingOptions {
	/**
	 * They key to order the files by
	 *
	 * @default FilesSortingMode.Name
	 */
	sortingMode?: TFilesSortingMode | string

	/**
	 * @default 'asc'
	 */
	sortingOrder?: SortingOrder

	/**
	 * If set to true nodes marked as favorites are ordered on top of all other nodes
	 *
	 * @default false
	 */
	sortFavoritesFirst?: boolean

	/**
	 * If set to true folders are ordered on top of files
	 *
	 * @default false
	 */
	sortFoldersFirst?: boolean
}

/**
 * Sort files and folders according to the sorting options
 *
 * @param nodes Nodes to sort
 * @param options Sorting options
 */
export function sortNodes(nodes: readonly INode[], options: FilesSortingOptions = {}): INode[] {
	const sortingOptions = {
		// Default to sort by name
		sortingMode: FilesSortingMode.Name,
		// Default to sort ascending
		sortingOrder: 'asc' as const,
		...options,
	}

	/**
	 * Get the basename without any extension if the current node is a file
	 *
	 * @param node - The node to get the basename of
	 */
	function basename(node: INode): string {
		const name = node.displayname || node.attributes?.displayname || node.basename || ''
		if (node.type === FileType.Folder) {
			return name
		}

		return name.lastIndexOf('.') > 0
			? name.slice(0, name.lastIndexOf('.'))
			: name
	}

	const identifiers = [
		// 1: Sort favorites first if enabled
		...(sortingOptions.sortFavoritesFirst ? [(v: INode) => v.attributes?.favorite !== 1] : []),
		// 2: Sort folders first if sorting by name
		...(sortingOptions.sortFoldersFirst ? [(v: INode) => v.type !== 'folder'] : []),
		// 3: Use sorting mode if NOT basename (to be able to use display name too)
		// NOTE: A folder's size or a custom attribute may be unavailable. When both
		// the property and attribute are undefined, orderBy currently compares
		// them as the string "undefined" using locale-aware collation.
		...(sortingOptions.sortingMode !== FilesSortingMode.Name ? [(v: INode) => v[sortingOptions.sortingMode] ?? v.attributes[sortingOptions.sortingMode]] : []),
		// 4: Use display name if available, fallback to name
		(v: INode) => basename(v),
		// 5: Finally, use basename if all previous sorting methods failed
		(v: INode) => v.basename,
	]
	const orders = [
		// (for 1): always sort favorites before normal files
		...(sortingOptions.sortFavoritesFirst ? ['asc'] : []),
		// (for 2): always sort folders before files
		...(sortingOptions.sortFoldersFirst ? ['asc'] : []),
		// (for 3): Reverse if sorting by mtime as mtime higher means edited more recent -> lower
		...(sortingOptions.sortingMode === FilesSortingMode.Modified ? [sortingOptions.sortingOrder === 'asc' ? 'desc' : 'asc'] : []),
		// (also for 3 so make sure not to conflict with 2 and 3)
		...(sortingOptions.sortingMode !== FilesSortingMode.Modified && sortingOptions.sortingMode !== FilesSortingMode.Name ? [sortingOptions.sortingOrder] : []),
		// for 4: use configured sorting direction
		sortingOptions.sortingOrder,
		// for 5: use configured sorting direction
		sortingOptions.sortingOrder,
	] as ('asc' | 'desc')[]

	return orderBy(nodes, identifiers, orders)
}
