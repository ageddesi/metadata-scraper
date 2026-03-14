const { getMetaDataWithInfo } = require('../lib')

async function basicCachingExample() {
    console.log('=== Basic Caching Example ===\n')

    const url = 'https://github.com'

    console.log('First request (will fetch from network):')
    const start1 = Date.now()
    const result1 = await getMetaDataWithInfo(url, {
        cache: {
            enabled: true,
            ttl: 60000
        }
    })
    console.log(`Time: ${Date.now() - start1}ms`)
    console.log(`Title: ${result1.metadata.title}`)
    console.log(`From cache: ${result1.fromCache}\n`)

    console.log('Second request (should hit cache):')
    const start2 = Date.now()
    const result2 = await getMetaDataWithInfo(url, {
        cache: {
            enabled: true,
            ttl: 60000
        }
    })
    console.log(`Time: ${Date.now() - start2}ms`)
    console.log(`Title: ${result2.metadata.title}`)
    console.log(`From cache: ${result2.fromCache}`)
    console.log(`Fetched at: ${new Date(result2.fetchedAt).toISOString()}\n`)
}

async function forceRefreshExample() {
    console.log('=== Force Refresh Example ===\n')

    const url = 'https://github.com'

    const cached = await getMetaDataWithInfo(url, {
        cache: { enabled: true }
    })
    console.log(`Cached result (from cache: ${cached.fromCache})`)

    const fresh = await getMetaDataWithInfo(url, {
        cache: { enabled: true },
        forceRefresh: true
    })
    console.log(`Fresh result after forceRefresh (from cache: ${fresh.fromCache})\n`)
}

async function historicalDataExample() {
    console.log('=== Historical Data Example ===\n')

    const { getMetaDataHistory, clearCache, getMetaData } = require('../lib')
    const url = 'https://example.com'

    await clearCache()

    for (let i = 0; i < 3; i++) {
        await getMetaData(url, {
            cache: {
                enabled: true,
                historyEnabled: true
            },
            forceRefresh: true
        })
        console.log(`Fetch ${i + 1} completed`)
        await new Promise(resolve => setTimeout(resolve, 100))
    }

    const history = await getMetaDataHistory(url)
    console.log(`\nHistory entries: ${history.length}`)
    history.forEach((entry) => {
        console.log(`  Version ${entry.version}: fetched at ${new Date(entry.fetchedAt).toISOString()}`)
    })
    console.log()
}

async function fileCacheExample() {
    console.log('=== File-Based Cache Example ===\n')

    const { FileCache, getMetaData } = require('../lib')
    const path = require('path')
    
    const cacheDir = path.join(__dirname, '.cache-example')
    const fileCache = new FileCache({ cacheDir })

    const url = 'https://github.com'
    const metadata = await getMetaData(url, {
        cache: {
            enabled: true,
            storage: fileCache,
            storeHtml: false
        }
    })

    console.log(`Title: ${metadata.title}`)
    console.log(`Cache directory: ${fileCache.getCacheDir()}`)
    console.log(`Cache size: ${await fileCache.size()} entries\n`)
}

async function cacheManagementExample() {
    console.log('=== Cache Management Example ===\n')

    const { getCachedUrls, getCacheSize, removeCachedUrl, clearCache, getMetaData } = require('../lib')

    await clearCache()

    const urls = [
        'https://github.com',
        'https://google.com',
        'https://example.com'
    ]

    console.log('Caching multiple URLs...')
    for (const url of urls) {
        try {
            await getMetaData(url, { cache: { enabled: true }, timeout: 5000 })
            console.log(`  Cached: ${url}`)
        } catch (e) {
            console.log(`  Failed: ${url}`)
        }
    }

    console.log(`\nCache size: ${await getCacheSize()}`)
    console.log('Cached URLs:')
    const cachedUrls = await getCachedUrls()
    cachedUrls.forEach(u => console.log(`  - ${u}`))

    if (cachedUrls.length > 0) {
        const urlToRemove = cachedUrls[0]
        await removeCachedUrl(urlToRemove)
        console.log(`\nRemoved: ${urlToRemove}`)
        console.log(`Cache size after removal: ${await getCacheSize()}`)
    }

    await clearCache()
    console.log(`Cache size after clear: ${await getCacheSize()}\n`)
}

async function main() {
    try {
        await basicCachingExample()
        await forceRefreshExample()
        await historicalDataExample()
        await fileCacheExample()
        await cacheManagementExample()
        console.log('All examples completed!')
    } catch (error) {
        console.error('Error:', error.message)
    }
}

main()
