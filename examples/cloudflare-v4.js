const getMetaData = require('../lib')
const { CloudflareCrawlLayerV4 } = require('../lib')

const runWithContentEndpoint = async function() {
	console.log('=== Using Cloudflare V4 Content Endpoint ===\n')
	
	const url = 'https://example.com'
	const data = await getMetaData(url, {
		cloudflareV4: {
			accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
			apiToken: process.env.CLOUDFLARE_API_TOKEN,
			useContentEndpoint: true,
			waitUntil: 'networkidle0'
		}
	})
	
	console.log('Metadata extracted:', data)
	console.log()
}

const runWithCrawlEndpoint = async function() {
	console.log('=== Using Cloudflare V4 Crawl Endpoint ===\n')
	
	const url = 'https://example.com'
	const data = await getMetaData(url, {
		cloudflareV4: {
			accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
			apiToken: process.env.CLOUDFLARE_API_TOKEN,
			useCrawlEndpoint: true,
			crawlOptions: {
				maxPages: 1,
				maxDepth: 0,
				outputFormat: 'html'
			}
		}
	})
	
	console.log('Metadata extracted:', data)
	console.log()
}

const runDirectCrawlLayer = async function() {
	console.log('=== Using CloudflareCrawlLayerV4 Directly ===\n')
	
	const layer = new CloudflareCrawlLayerV4({
		accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
		apiToken: process.env.CLOUDFLARE_API_TOKEN
	})
	
	const html = await layer.fetchContent('https://example.com', {
		waitUntil: 'networkidle0',
		waitForSelector: 'body'
	})
	
	console.log('HTML length:', html.length)
	console.log('HTML preview:', html.substring(0, 500) + '...')
	console.log()
}

const runCrawlMultiplePages = async function() {
	console.log('=== Crawling Multiple Pages ===\n')
	
	const layer = new CloudflareCrawlLayerV4({
		accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
		apiToken: process.env.CLOUDFLARE_API_TOKEN
	})
	
	const pages = await layer.crawlAndWait('https://example.com', {
		maxPages: 5,
		maxDepth: 1,
		outputFormat: 'html',
		render: true
	})
	
	console.log(`Crawled ${pages.length} pages:`)
	pages.forEach(page => {
		console.log(`  - ${page.url} (${page.statusCode})`)
	})
	console.log()
}

const run = async function() {
	if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_API_TOKEN) {
		console.error('Error: Please set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN environment variables')
		console.log('\nExample:')
		console.log('  export CLOUDFLARE_ACCOUNT_ID="your-account-id"')
		console.log('  export CLOUDFLARE_API_TOKEN="your-api-token"')
		console.log('  node examples/cloudflare-v4.js')
		process.exit(1)
	}

	try {
		await runWithContentEndpoint()
		await runWithCrawlEndpoint()
		await runDirectCrawlLayer()
		await runCrawlMultiplePages()
	} catch (error) {
		console.error('Error:', error.message)
		process.exit(1)
	}
}

run()
