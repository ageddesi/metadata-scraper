import * as fs from 'fs'
import * as path from 'path'
import { CacheEntry, CacheStorage, HistoricalEntry } from './types'

interface FileCacheOptions {
    cacheDir?: string
    maxHistoryPerUrl?: number
}

export class FileCache implements CacheStorage {
    private cacheDir: string
    private historyDir: string
    private maxHistoryPerUrl: number

    constructor(options: FileCacheOptions = {}) {
        this.cacheDir = options.cacheDir ?? path.join(process.cwd(), '.metadata-cache')
        this.historyDir = path.join(this.cacheDir, 'history')
        this.maxHistoryPerUrl = options.maxHistoryPerUrl ?? 10
        this.ensureDirectories()
    }

    private ensureDirectories(): void {
        if (!fs.existsSync(this.cacheDir)) {
            fs.mkdirSync(this.cacheDir, { recursive: true })
        }
        if (!fs.existsSync(this.historyDir)) {
            fs.mkdirSync(this.historyDir, { recursive: true })
        }
    }

    private getFilePath(key: string): string {
        const safeKey = this.encodeKey(key)
        return path.join(this.cacheDir, `${safeKey}.json`)
    }

    private getHistoryFilePath(key: string): string {
        const safeKey = this.encodeKey(key)
        return path.join(this.historyDir, `${safeKey}.json`)
    }

    private encodeKey(key: string): string {
        return Buffer.from(key).toString('base64').replace(/[/+=]/g, '_')
    }

    async get(key: string): Promise<CacheEntry | undefined> {
        const filePath = this.getFilePath(key)
        
        try {
            if (!fs.existsSync(filePath)) {
                return undefined
            }

            const content = fs.readFileSync(filePath, 'utf-8')
            const entry: CacheEntry = JSON.parse(content)

            if (entry.expiresAt && entry.expiresAt < Date.now()) {
                await this.delete(key)
                return undefined
            }

            return entry
        } catch {
            return undefined
        }
    }

    async set(key: string, entry: CacheEntry): Promise<void> {
        const filePath = this.getFilePath(key)
        
        try {
            fs.writeFileSync(filePath, JSON.stringify(entry, null, 2), 'utf-8')
        } catch (error) {
            console.error(`Failed to write cache entry for ${key}:`, error)
        }
    }

    async delete(key: string): Promise<boolean> {
        const filePath = this.getFilePath(key)
        
        try {
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath)
                return true
            }
            return false
        } catch {
            return false
        }
    }

    async clear(): Promise<void> {
        try {
            const files = fs.readdirSync(this.cacheDir)
            for (const file of files) {
                const filePath = path.join(this.cacheDir, file)
                const stat = fs.statSync(filePath)
                if (stat.isFile() && file.endsWith('.json')) {
                    fs.unlinkSync(filePath)
                }
            }

            const historyFiles = fs.readdirSync(this.historyDir)
            for (const file of historyFiles) {
                fs.unlinkSync(path.join(this.historyDir, file))
            }
        } catch (error) {
            console.error('Failed to clear cache:', error)
        }
    }

    async has(key: string): Promise<boolean> {
        const entry = await this.get(key)
        return entry !== undefined
    }

    async keys(): Promise<string[]> {
        try {
            const files = fs.readdirSync(this.cacheDir)
            const keys: string[] = []
            
            for (const file of files) {
                if (file.endsWith('.json')) {
                    const filePath = path.join(this.cacheDir, file)
                    const stat = fs.statSync(filePath)
                    if (stat.isFile()) {
                        try {
                            const content = fs.readFileSync(filePath, 'utf-8')
                            const entry: CacheEntry = JSON.parse(content)
                            if (!entry.expiresAt || entry.expiresAt >= Date.now()) {
                                keys.push(entry.url)
                            }
                        } catch {
                            continue
                        }
                    }
                }
            }
            
            return keys
        } catch {
            return []
        }
    }

    async size(): Promise<number> {
        const keys = await this.keys()
        return keys.length
    }

    async getHistory(key: string): Promise<HistoricalEntry[]> {
        const filePath = this.getHistoryFilePath(key)
        
        try {
            if (!fs.existsSync(filePath)) {
                return []
            }

            const content = fs.readFileSync(filePath, 'utf-8')
            return JSON.parse(content)
        } catch {
            return []
        }
    }

    async addToHistory(key: string, entry: CacheEntry): Promise<void> {
        const filePath = this.getHistoryFilePath(key)
        
        try {
            const historyList: HistoricalEntry[] = await this.getHistory(key)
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

            fs.writeFileSync(filePath, JSON.stringify(historyList, null, 2), 'utf-8')
        } catch (error) {
            console.error(`Failed to add history entry for ${key}:`, error)
        }
    }

    getCacheDir(): string {
        return this.cacheDir
    }
}
