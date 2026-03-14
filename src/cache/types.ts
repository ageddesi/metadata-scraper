import { MetaData } from '../types'

export interface CacheEntry {
    url: string
    metadata: MetaData
    fetchedAt: number
    expiresAt?: number
    html?: string
}

export interface HistoricalEntry extends CacheEntry {
    version: number
}

export interface CacheStats {
    hits: number
    misses: number
    size: number
    oldestEntry?: number
    newestEntry?: number
}

export interface CacheOptions {
    enabled?: boolean
    ttl?: number
    maxSize?: number
    storeHtml?: boolean
    historyEnabled?: boolean
    maxHistoryPerUrl?: number
    storage?: CacheStorage
}

export interface CacheStorage {
    get(key: string): Promise<CacheEntry | undefined>
    set(key: string, entry: CacheEntry): Promise<void>
    delete(key: string): Promise<boolean>
    clear(): Promise<void>
    has(key: string): Promise<boolean>
    keys(): Promise<string[]>
    size(): Promise<number>
    getHistory?(key: string): Promise<HistoricalEntry[]>
    addToHistory?(key: string, entry: CacheEntry): Promise<void>
}

export const DEFAULT_CACHE_OPTIONS: Required<Omit<CacheOptions, 'storage'>> = {
    enabled: true,
    ttl: 3600000,
    maxSize: 1000,
    storeHtml: false,
    historyEnabled: false,
    maxHistoryPerUrl: 10
}
