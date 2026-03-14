import got from 'got'
import * as domino from 'domino'

import { Options, Context, RuleSet, MetaData, CacheConfig, CacheStorageInterface, CacheEntryData, MetaDataResult, HistoricalEntryData } from './types'

export * from './types'
export * from './cache'

import { metaDataRules } from './rules'
import { MemoryCache } from './cache/MemoryCache'
import { FileCache } from './cache/FileCache'

const defaultOptions = {
	maxRedirects: 5,
	ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.36',
	lang: '*',
	timeout: 10000,
	forceImageHttps: true,
	customRules: {}
}

const defaultCacheConfig: Required<Omit<CacheConfig, 'storage' | 'cacheDir'>> = {
	enabled: false,
	ttl: 3600000,
	maxSize: 1000,
	storeHtml: false,
	historyEnabled: false,
	maxHistoryPerUrl: 10
}

let globalCacheStorage: CacheStorageInterface | null = null

function getCacheStorage(config: CacheConfig): CacheStorageInterface {
	if (typeof config.storage === 'object') {
		return config.storage
	}

	if (config.storage === 'file') {
		return new FileCache({
			cacheDir: config.cacheDir,
			maxHistoryPerUrl: config.maxHistoryPerUrl
		})
	}

	if (!globalCacheStorage) {
		globalCacheStorage = new MemoryCache({
			maxSize: config.maxSize,
			maxHistoryPerUrl: config.maxHistoryPerUrl
		})
	}

	return globalCacheStorage
}

function normalizeUrl(url: string): string {
	try {
		const parsed = new URL(url)
		parsed.hash = ''
		return parsed.toString()
	} catch {
		return url
	}
}

const runRule = function(ruleSet: RuleSet, doc: Document, context: Context) {
	let maxScore = 0
	let value

	for (let currRule = 0; currRule < ruleSet.rules.length; currRule++) {
		const [ query, handler ] = ruleSet.rules[currRule]

		const elements = Array.from(doc.querySelectorAll(query))
		if (elements.length) {
			for (const element of elements) {
				let score = ruleSet.rules.length - currRule

				if (ruleSet.scorer) {
					const newScore = ruleSet.scorer(element, score)

					if (newScore) {
						score = newScore
					}
				}

				if (score > maxScore) {
					maxScore = score
					value = handler(element)
				}
			}
		}
	}

	if (value) {
		if (ruleSet.processor) {
			value = ruleSet.processor(value, context)
		}

		return value
	}

	if ((!value || value.length < 1) && ruleSet.defaultValue) {
		return ruleSet.defaultValue(context)
	}

	return undefined
}

const getMetaData = async function(input: string | Partial<Options>, inputOptions: Partial<Options> = {}): Promise<MetaData> {

	let url
	if (typeof input === 'object') {
		inputOptions = input
		url = input.url || ''
	} else {
		url = input
	}

	const options = Object.assign({}, defaultOptions, inputOptions)
	const cacheConfig = { ...defaultCacheConfig, ...options.cache }
	const normalizedUrl = normalizeUrl(url)

	if (cacheConfig.enabled && !options.forceRefresh && !options.html) {
		const cacheStorage = getCacheStorage(cacheConfig)
		const cachedEntry = await cacheStorage.get(normalizedUrl)

		if (cachedEntry) {
			return cachedEntry.metadata
		}
	}

	const rules: Record<string, RuleSet> = { ...metaDataRules }
	Object.keys(options.customRules).forEach((key: string) => {
		rules[key] = {
			rules: [ ...metaDataRules[key].rules, ...options.customRules[key].rules ],
			defaultValue: options.customRules[key].defaultValue || metaDataRules[key].defaultValue,
			processor: options.customRules[key].processor || metaDataRules[key].processor
		}
	})

	let html
	if (!options.html) {
		const response = await got(url, {
			headers: {
				'User-Agent': options.ua,
				'Accept-Language': options.lang
			},
			timeout: options.timeout,
			...(options.maxRedirects === 0 ? { followRedirect: false } : { maxRedirects: options.maxRedirects })
		})
		html = response.body
	} else {
		html = options.html
	}

	const metadata: MetaData = {}
	const context: Context = {
		url,
		options
	}

	const doc = domino.createWindow(html).document

	Object.keys(rules).map((key: string) => {
		const ruleSet = rules[key]
		metadata[key] = runRule(ruleSet, doc, context) || undefined
	})

	if (cacheConfig.enabled && !options.html) {
		const cacheStorage = getCacheStorage(cacheConfig)
		const now = Date.now()
		const entry: CacheEntryData = {
			url: normalizedUrl,
			metadata,
			fetchedAt: now,
			expiresAt: cacheConfig.ttl > 0 ? now + cacheConfig.ttl : undefined,
			html: cacheConfig.storeHtml ? html : undefined
		}

		await cacheStorage.set(normalizedUrl, entry)

		if (cacheConfig.historyEnabled && cacheStorage.addToHistory) {
			await cacheStorage.addToHistory(normalizedUrl, entry)
		}
	}

	return metadata
}

const getMetaDataWithInfo = async function(input: string | Partial<Options>, inputOptions: Partial<Options> = {}): Promise<MetaDataResult> {

	let url
	if (typeof input === 'object') {
		inputOptions = input
		url = input.url || ''
	} else {
		url = input
	}

	const options = Object.assign({}, defaultOptions, inputOptions)
	const cacheConfig = { ...defaultCacheConfig, ...options.cache }
	const normalizedUrl = normalizeUrl(url)

	if (cacheConfig.enabled && !options.forceRefresh && !options.html) {
		const cacheStorage = getCacheStorage(cacheConfig)
		const cachedEntry = await cacheStorage.get(normalizedUrl)

		if (cachedEntry) {
			return {
				metadata: cachedEntry.metadata,
				fromCache: true,
				fetchedAt: cachedEntry.fetchedAt,
				expiresAt: cachedEntry.expiresAt
			}
		}
	}

	const rules: Record<string, RuleSet> = { ...metaDataRules }
	Object.keys(options.customRules).forEach((key: string) => {
		rules[key] = {
			rules: [ ...metaDataRules[key].rules, ...options.customRules[key].rules ],
			defaultValue: options.customRules[key].defaultValue || metaDataRules[key].defaultValue,
			processor: options.customRules[key].processor || metaDataRules[key].processor
		}
	})

	let html
	if (!options.html) {
		const response = await got(url, {
			headers: {
				'User-Agent': options.ua,
				'Accept-Language': options.lang
			},
			timeout: options.timeout,
			...(options.maxRedirects === 0 ? { followRedirect: false } : { maxRedirects: options.maxRedirects })
		})
		html = response.body
	} else {
		html = options.html
	}

	const metadata: MetaData = {}
	const context: Context = {
		url,
		options
	}

	const doc = domino.createWindow(html).document

	Object.keys(rules).map((key: string) => {
		const ruleSet = rules[key]
		metadata[key] = runRule(ruleSet, doc, context) || undefined
	})

	const now = Date.now()
	const expiresAt = cacheConfig.ttl > 0 ? now + cacheConfig.ttl : undefined

	if (cacheConfig.enabled && !options.html) {
		const cacheStorage = getCacheStorage(cacheConfig)
		const entry: CacheEntryData = {
			url: normalizedUrl,
			metadata,
			fetchedAt: now,
			expiresAt,
			html: cacheConfig.storeHtml ? html : undefined
		}

		await cacheStorage.set(normalizedUrl, entry)

		if (cacheConfig.historyEnabled && cacheStorage.addToHistory) {
			await cacheStorage.addToHistory(normalizedUrl, entry)
		}
	}

	return {
		metadata,
		fromCache: false,
		fetchedAt: now,
		expiresAt
	}
}

async function getCachedMetaData(url: string, cacheConfig?: CacheConfig): Promise<CacheEntryData | undefined> {
	const config = { ...defaultCacheConfig, ...cacheConfig, enabled: true }
	const cacheStorage = getCacheStorage(config)
	const normalizedUrl = normalizeUrl(url)
	return cacheStorage.get(normalizedUrl)
}

async function getMetaDataHistory(url: string, cacheConfig?: CacheConfig): Promise<HistoricalEntryData[]> {
	const config = { ...defaultCacheConfig, ...cacheConfig, enabled: true }
	const cacheStorage = getCacheStorage(config)
	const normalizedUrl = normalizeUrl(url)
	
	if (cacheStorage.getHistory) {
		return cacheStorage.getHistory(normalizedUrl)
	}
	
	return []
}

async function clearCache(cacheConfig?: CacheConfig): Promise<void> {
	const config = { ...defaultCacheConfig, ...cacheConfig, enabled: true }
	const cacheStorage = getCacheStorage(config)
	await cacheStorage.clear()
}

async function removeCachedUrl(url: string, cacheConfig?: CacheConfig): Promise<boolean> {
	const config = { ...defaultCacheConfig, ...cacheConfig, enabled: true }
	const cacheStorage = getCacheStorage(config)
	const normalizedUrl = normalizeUrl(url)
	return cacheStorage.delete(normalizedUrl)
}

async function getCacheSize(cacheConfig?: CacheConfig): Promise<number> {
	const config = { ...defaultCacheConfig, ...cacheConfig, enabled: true }
	const cacheStorage = getCacheStorage(config)
	return cacheStorage.size()
}

async function getCachedUrls(cacheConfig?: CacheConfig): Promise<string[]> {
	const config = { ...defaultCacheConfig, ...cacheConfig, enabled: true }
	const cacheStorage = getCacheStorage(config)
	return cacheStorage.keys()
}

function resetGlobalCache(): void {
	globalCacheStorage = null
}

export {
	getMetaData,
	getMetaDataWithInfo,
	getCachedMetaData,
	getMetaDataHistory,
	clearCache,
	removeCachedUrl,
	getCacheSize,
	getCachedUrls,
	resetGlobalCache
}

export default getMetaData
module.exports = getMetaData
module.exports.getMetaData = getMetaData
module.exports.getMetaDataWithInfo = getMetaDataWithInfo
module.exports.getCachedMetaData = getCachedMetaData
module.exports.getMetaDataHistory = getMetaDataHistory
module.exports.clearCache = clearCache
module.exports.removeCachedUrl = removeCachedUrl
module.exports.getCacheSize = getCacheSize
module.exports.getCachedUrls = getCachedUrls
module.exports.resetGlobalCache = resetGlobalCache
