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

export interface Options {
    maxRedirects?: number
    ua?: string
    lang?: string
    timeout?: number
    forceImageHttps?: boolean
    html?: string
    url?: string
    customRules?: Record<string, RuleSet>
    cache?: CacheConfig
    forceRefresh?: boolean
}

export interface CacheConfig {
    enabled?: boolean
    ttl?: number
    maxSize?: number
    storeHtml?: boolean
    historyEnabled?: boolean
    maxHistoryPerUrl?: number
    storage?: 'memory' | 'file' | CacheStorageInterface
    cacheDir?: string
}

export interface CacheStorageInterface {
    get(key: string): Promise<CacheEntryData | undefined>
    set(key: string, entry: CacheEntryData): Promise<void>
    delete(key: string): Promise<boolean>
    clear(): Promise<void>
    has(key: string): Promise<boolean>
    keys(): Promise<string[]>
    size(): Promise<number>
    getHistory?(key: string): Promise<HistoricalEntryData[]>
    addToHistory?(key: string, entry: CacheEntryData): Promise<void>
}

export interface CacheEntryData {
    url: string
    metadata: MetaData
    fetchedAt: number
    expiresAt?: number
    html?: string
}

export interface HistoricalEntryData extends CacheEntryData {
    version: number
}

export interface MetaDataResult {
    metadata: MetaData
    fromCache: boolean
    fetchedAt?: number
    expiresAt?: number
}