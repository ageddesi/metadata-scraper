export interface MetaData {
    title?: string
    description?: string
    icon?: string
    image?: string
    keywords?: string[]
    language?: string
    type?: string
    url?: string
    provider?: string
    [x: string]: string | string[] | undefined
}

export type MetadataRule = [
    string,
    (el: Element) => (string | null)
]

export interface Context {
    url: string
    options: Options
}

export interface RuleSet {
    rules: MetadataRule[],
    defaultValue?: (context: Context) => string | string[]
    scorer?: (el: Element, score: any) => any
    processor?: ((input: any, context: Context) => any)
}

export interface CloudflareV4Config {
    accountId: string
    apiToken: string
    useContentEndpoint?: boolean
    useCrawlEndpoint?: boolean
    waitForSelector?: string
    waitUntil?: 'load' | 'domcontentloaded' | 'networkidle0' | 'networkidle2'
    rejectRequestPattern?: string[]
    crawlOptions?: {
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
}

export interface Options {
    maxRedirects?: number
    ua?: string
    lang?: string
    timeout?: number
    forceImageHttps?: boolean
    html?: string
    url?: string
    customRules?: Record<string, RuleSet>
    cloudflareV4?: CloudflareV4Config
}