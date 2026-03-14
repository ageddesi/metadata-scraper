import got, { Got } from 'got'

export interface CloudflareV4Options {
	accountId: string
	apiToken: string
	useContentEndpoint?: boolean
	useCrawlEndpoint?: boolean
	waitForSelector?: string
	waitUntil?: 'load' | 'domcontentloaded' | 'networkidle0' | 'networkidle2'
	timeout?: number
	rejectRequestPattern?: string[]
	crawlOptions?: CloudflareCrawlOptions
}

export interface CloudflareCrawlOptions {
	maxPages?: number
	maxDepth?: number
	includeSelectors?: string[]
	excludeSelectors?: string[]
	includePatterns?: string[]
	excludePatterns?: string[]
	render?: boolean
	modifiedSince?: string
	maxAge?: number
	outputFormat?: 'html' | 'markdown' | 'json'
	discoverFrom?: 'sitemap' | 'links' | 'both'
}

export interface CloudflareContentResponse {
	success: boolean
	html?: string
	errors?: Array<{ code: number; message: string }>
}

export interface CloudflareCrawlJobResponse {
	success: boolean
	result?: {
		id: string
		status: 'pending' | 'running' | 'completed' | 'failed'
	}
	errors?: Array<{ code: number; message: string }>
}

export interface CloudflareCrawlResultPage {
	url: string
	html?: string
	markdown?: string
	json?: Record<string, unknown>
	statusCode: number
	contentType?: string
	lastModified?: string
}

export interface CloudflareCrawlResultResponse {
	success: boolean
	result?: {
		id: string
		status: 'pending' | 'running' | 'completed' | 'failed'
		startedAt?: string
		completedAt?: string
		pages?: CloudflareCrawlResultPage[]
		totalPages?: number
		crawledPages?: number
	}
	errors?: Array<{ code: number; message: string }>
}

export class CloudflareCrawlLayerV4 {
	private accountId: string
	private apiToken: string
	private client: Got
	private baseUrl: string
	private defaultWaitUntil: 'load' | 'domcontentloaded' | 'networkidle0' | 'networkidle2'
	private defaultTimeout: number

	constructor(options: CloudflareV4Options) {
		if (!options.accountId) {
			throw new Error('Cloudflare accountId is required')
		}
		if (!options.apiToken) {
			throw new Error('Cloudflare apiToken is required')
		}

		this.accountId = options.accountId
		this.apiToken = options.apiToken
		this.baseUrl = `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/browser-rendering`
		this.defaultWaitUntil = options.waitUntil || 'networkidle0'
		this.defaultTimeout = options.timeout || 30000

		this.client = got.extend({
			prefixUrl: this.baseUrl,
			headers: {
				'Authorization': `Bearer ${this.apiToken}`,
				'Content-Type': 'application/json'
			},
			timeout: {
				request: this.defaultTimeout
			},
			responseType: 'json'
		})
	}

	async fetchContent(
		url: string,
		options: {
			waitForSelector?: string
			waitUntil?: 'load' | 'domcontentloaded' | 'networkidle0' | 'networkidle2'
			timeout?: number
			rejectRequestPattern?: string[]
		} = {}
	): Promise<string> {
		const requestBody: Record<string, unknown> = {
			url,
			gotoOptions: {
				waitUntil: options.waitUntil || this.defaultWaitUntil,
				timeout: options.timeout || this.defaultTimeout
			}
		}

		if (options.waitForSelector) {
			requestBody.waitForSelector = {
				selector: options.waitForSelector,
				timeout: options.timeout || this.defaultTimeout
			}
		}

		if (options.rejectRequestPattern && options.rejectRequestPattern.length > 0) {
			requestBody.rejectRequestPattern = options.rejectRequestPattern
		}

		try {
			const response = await this.client.post<CloudflareContentResponse>('content', {
				json: requestBody
			})

			if (!response.body.success) {
				const errorMsg = response.body.errors?.map(e => e.message).join(', ') || 'Unknown error'
				throw new Error(`Cloudflare content fetch failed: ${errorMsg}`)
			}

			if (!response.body.html) {
				throw new Error('Cloudflare returned empty HTML content')
			}

			return response.body.html
		} catch (error) {
			if (error instanceof Error) {
				throw new Error(`Cloudflare content fetch error: ${error.message}`)
			}
			throw error
		}
	}

	async startCrawl(
		url: string,
		options: CloudflareCrawlOptions = {}
	): Promise<string> {
		const requestBody: Record<string, unknown> = {
			url,
			maxPages: options.maxPages || 10,
			maxDepth: options.maxDepth || 2,
			render: options.render !== false,
			outputFormat: options.outputFormat || 'html',
			discoverFrom: options.discoverFrom || 'both'
		}

		if (options.includeSelectors && options.includeSelectors.length > 0) {
			requestBody.includeSelectors = options.includeSelectors
		}

		if (options.excludeSelectors && options.excludeSelectors.length > 0) {
			requestBody.excludeSelectors = options.excludeSelectors
		}

		if (options.includePatterns && options.includePatterns.length > 0) {
			requestBody.includePatterns = options.includePatterns
		}

		if (options.excludePatterns && options.excludePatterns.length > 0) {
			requestBody.excludePatterns = options.excludePatterns
		}

		if (options.modifiedSince) {
			requestBody.modifiedSince = options.modifiedSince
		}

		if (options.maxAge !== undefined) {
			requestBody.maxAge = options.maxAge
		}

		try {
			const response = await this.client.post<CloudflareCrawlJobResponse>('crawl', {
				json: requestBody
			})

			if (!response.body.success || !response.body.result?.id) {
				const errorMsg = response.body.errors?.map(e => e.message).join(', ') || 'Unknown error'
				throw new Error(`Cloudflare crawl start failed: ${errorMsg}`)
			}

			return response.body.result.id
		} catch (error) {
			if (error instanceof Error) {
				throw new Error(`Cloudflare crawl start error: ${error.message}`)
			}
			throw error
		}
	}

	async getCrawlStatus(jobId: string): Promise<CloudflareCrawlResultResponse['result']> {
		try {
			const response = await this.client.get<CloudflareCrawlResultResponse>(`crawl/${jobId}`)

			if (!response.body.success || !response.body.result) {
				const errorMsg = response.body.errors?.map(e => e.message).join(', ') || 'Unknown error'
				throw new Error(`Cloudflare crawl status fetch failed: ${errorMsg}`)
			}

			return response.body.result
		} catch (error) {
			if (error instanceof Error) {
				throw new Error(`Cloudflare crawl status error: ${error.message}`)
			}
			throw error
		}
	}

	async waitForCrawlCompletion(
		jobId: string,
		options: {
			pollInterval?: number
			maxWaitTime?: number
		} = {}
	): Promise<CloudflareCrawlResultResponse['result']> {
		const pollInterval = options.pollInterval || 5000
		const maxWaitTime = options.maxWaitTime || 300000
		const startTime = Date.now()

		while (Date.now() - startTime < maxWaitTime) {
			const result = await this.getCrawlStatus(jobId)

			if (result?.status === 'completed') {
				return result
			}

			if (result?.status === 'failed') {
				throw new Error(`Cloudflare crawl job failed: ${jobId}`)
			}

			await this.sleep(pollInterval)
		}

		throw new Error(`Cloudflare crawl job timed out after ${maxWaitTime}ms`)
	}

	async crawlAndWait(
		url: string,
		crawlOptions: CloudflareCrawlOptions = {},
		waitOptions: {
			pollInterval?: number
			maxWaitTime?: number
		} = {}
	): Promise<CloudflareCrawlResultPage[]> {
		const jobId = await this.startCrawl(url, crawlOptions)
		const result = await this.waitForCrawlCompletion(jobId, waitOptions)

		if (!result?.pages || result.pages.length === 0) {
			throw new Error('Cloudflare crawl returned no pages')
		}

		return result.pages
	}

	async fetchSinglePageHtml(
		url: string,
		options: CloudflareCrawlOptions = {}
	): Promise<string> {
		const pages = await this.crawlAndWait(
			url,
			{
				...options,
				maxPages: 1,
				maxDepth: 0,
				outputFormat: 'html'
			},
			{
				pollInterval: 2000,
				maxWaitTime: 60000
			}
		)

		const page = pages.find(p => p.url === url) || pages[0]

		if (!page?.html) {
			throw new Error('Cloudflare crawl returned no HTML for the requested URL')
		}

		return page.html
	}

	private sleep(ms: number): Promise<void> {
		return new Promise(resolve => setTimeout(resolve, ms))
	}
}

export async function createCloudflareV4Layer(options: CloudflareV4Options): Promise<CloudflareCrawlLayerV4> {
	return new CloudflareCrawlLayerV4(options)
}

export async function fetchWithCloudflareV4(
	url: string,
	options: CloudflareV4Options & {
		waitForSelector?: string
		rejectRequestPattern?: string[]
	}
): Promise<string> {
	const layer = new CloudflareCrawlLayerV4(options)

	if (options.useCrawlEndpoint) {
		return layer.fetchSinglePageHtml(url, options.crawlOptions)
	}

	return layer.fetchContent(url, {
		waitForSelector: options.waitForSelector,
		waitUntil: options.waitUntil,
		timeout: options.timeout,
		rejectRequestPattern: options.rejectRequestPattern
	})
}

export default CloudflareCrawlLayerV4
