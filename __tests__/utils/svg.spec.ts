/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest'
import { isSvg } from '../../lib/utils/svg.ts'

describe('isSvg', () => {
	it.each([
		['empty element', '<svg></svg>'],
		['self-closing element', '<svg/>'],
		['element with children', '<svg><circle r="45" cx="50" cy="50" fill="red" /></svg>'],
		['SVG namespace', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'],
		['prefixed SVG namespace', '<svg:svg xmlns:svg="http://www.w3.org/2000/svg"/>'],
		['surrounding whitespace', '  \n<svg xmlns="http://www.w3.org/2000/svg"></svg>\n '],
		['XML declaration', '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'],
		['XML declaration after whitespace', '  <?xml version="1.0"?><svg/>'],
		['leading comment', '<!-- icon --><svg/>'],
		['doctype', '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg xmlns="http://www.w3.org/2000/svg"/>'],
		['XML entity', '<svg><text>&amp;</text></svg>'],
	])('accepts %s', (_, value) => {
		expect(isSvg(value)).toBe(true)
	})

	it.each([
		['empty string', ''],
		['whitespace', '   '],
		['plain text', 'icon-group'],
		['unclosed element', '<svg>'],
		['mismatched closing tag', '<svg></g>'],
		['unclosed child', '<svg><path d="M0 0"></svg>'],
		['unquoted attribute', '<svg width=1></svg>'],
		['multiple root elements', '<svg></svg><svg></svg>'],
		['leading text', 'icon<svg></svg>'],
		['trailing text', '<svg></svg>icon'],
		['non-SVG XML', '<rss version="2.0"><channel/></rss>'],
		['svg in other namespace', '<svg xmlns="http://www.w3.org/1999/xhtml"/>'],
		['HTML document', '<html><body><svg></svg></body></html>'],
		['HTML with void element', '<svg><br></svg>'],
		['HTML wrapper element', '<div><svg></svg></div>'],
	])('rejects %s', (_, value) => {
		expect(isSvg(value)).toBe(false)
	})
})
