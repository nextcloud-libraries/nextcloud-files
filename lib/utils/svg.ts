/*
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'

/**
 * Check if a string is a well-formed XML document with an `<svg>` root element.
 * Requires a DOM implementation providing `DOMParser`.
 *
 * @param value - the string to check
 */
export function isSvg(value: string): boolean {
	const document = new DOMParser().parseFromString(value.trim(), 'image/svg+xml')
	const root = document.documentElement
	return root.localName === 'svg'
		&& (root.namespaceURI === SVG_NAMESPACE || root.namespaceURI === null)
		&& document.getElementsByTagName('parsererror').length === 0
}
