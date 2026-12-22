/*
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getCurrentUser } from '@nextcloud/auth'
import { generateRemoteUrl } from '@nextcloud/router'
import { getSharingToken, isPublicShare } from '@nextcloud/sharing/public'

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
