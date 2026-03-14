import { CacheEntry, CacheStorage, HistoricalEntry, CacheStats } from './types'

interface MemoryCacheOptions {
    maxSize?: number
    maxHistoryPerUrl?: number
}

export class MemoryCache implements CacheStorage {
    private cache: Map<string, CacheEntry>
    private history: Map<string, HistoricalEntry[]>
    private accessOrder: string[]
    private maxSize: number
    private maxHistoryPerUrl: number
    private stats: CacheStats

    constructor(options: MemoryCacheOptions = {}) {
        this.cache = new Map()
        this.history = new Map()
        this.accessOrder = []
        this.maxSize = options.maxSize ?? 1000
        this.maxHistoryPerUrl = options.maxHistoryPerUrl ?? 10
        this.stats = {
            hits: 0,
            misses: 0,
            size: 0
        }
    }

    async get(key: string): Promise<CacheEntry | undefined> {
        const entry = this.cache.get(key)
        
        if (!entry) {
            this.stats.misses++
            return undefined
        }

        if (entry.expiresAt && entry.expiresAt < Date.now()) {
            await this.delete(key)
            this.stats.misses++
            return undefined
        }

        this.stats.hits++
        this.updateAccessOrder(key)
        return entry
    }

    async set(key: string, entry: CacheEntry): Promise<void> {
        if (this.cache.size >= this.maxSize && !this.cache.has(key)) {
            await this.evictLRU()
        }

        this.cache.set(key, entry)
        this.updateAccessOrder(key)
        this.updateStats()
    }

    async delete(key: string): Promise<boolean> {
        const existed = this.cache.delete(key)
        this.accessOrder = this.accessOrder.filter(k => k !== key)
        this.updateStats()
        return existed
    }

    async clear(): Promise<void> {
        this.cache.clear()
        this.history.clear()
        this.accessOrder = []
        this.stats = {
            hits: 0,
            misses: 0,
            size: 0
        }
    }

    async has(key: string): Promise<boolean> {
        const entry = this.cache.get(key)
        if (!entry) return false
        
        if (entry.expiresAt && entry.expiresAt < Date.now()) {
            await this.delete(key)
            return false
        }
        
        return true
    }

    async keys(): Promise<string[]> {
        const validKeys: string[] = []
        const now = Date.now()
        
        this.cache.forEach((entry, key) => {
            if (!entry.expiresAt || entry.expiresAt >= now) {
                validKeys.push(key)
            }
        })
        
        return validKeys
    }

    async size(): Promise<number> {
        return this.cache.size
    }

    async getHistory(key: string): Promise<HistoricalEntry[]> {
        return this.history.get(key) ?? []
    }

    async addToHistory(key: string, entry: CacheEntry): Promise<void> {
        const historyList = this.history.get(key) ?? []
        const nextVersion = historyList.length > 0 
            ? Math.max(...historyList.map(h => h.version)) + 1 
            : 1

        const historicalEntry: HistoricalEntry = {
            ...entry,
            version: nextVersion
        }

        historyList.push(historicalEntry)

        while (historyList.length > this.maxHistoryPerUrl) {
            historyList.shift()
        }

        this.history.set(key, historyList)
    }

    getStats(): CacheStats {
        return { ...this.stats }
    }

    private updateAccessOrder(key: string): void {
        this.accessOrder = this.accessOrder.filter(k => k !== key)
        this.accessOrder.push(key)
    }

    private async evictLRU(): Promise<void> {
        if (this.accessOrder.length === 0) return
        
        const lruKey = this.accessOrder.shift()
        if (lruKey) {
            this.cache.delete(lruKey)
        }
    }

    private updateStats(): void {
        this.stats.size = this.cache.size
        
        let oldest: number | undefined
        let newest: number | undefined
        
        this.cache.forEach((entry) => {
            if (!oldest || entry.fetchedAt < oldest) {
                oldest = entry.fetchedAt
            }
            if (!newest || entry.fetchedAt > newest) {
                newest = entry.fetchedAt
            }
        })
        
        this.stats.oldestEntry = oldest
        this.stats.newestEntry = newest
    }
}
