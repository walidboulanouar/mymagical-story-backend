import { createHash } from 'crypto';

interface CacheEntry {
  key: string;
  normalizedText: string;
  response: any;
  timestamp: number;
  hits: number;
}

interface CacheOptions {
  maxEntries?: number;
  ttl?: number; // Time to live in milliseconds
  similarityThreshold?: number; // 0-1, how similar text needs to be
}

export class StoryCache {
  private cache: Map<string, CacheEntry> = new Map();
  private maxEntries: number;
  private ttl: number;
  private similarityThreshold: number;

  constructor(options: CacheOptions = {}) {
    this.maxEntries = options.maxEntries || 100;
    this.ttl = options.ttl || 24 * 60 * 60 * 1000; // 24 hours
    this.similarityThreshold = options.similarityThreshold || 0.85;
  }

  /**
   * Generate a normalized key from story text
   */
  private normalizeText(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, '') // Remove punctuation
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }

  /**
   * Generate hash from normalized text
   */
  private generateKey(normalizedText: string): string {
    return createHash('sha256')
      .update(normalizedText)
      .digest('hex')
      .substring(0, 16); // Short hash for efficiency
  }

  /**
   * Calculate similarity between two texts (simple word overlap)
   */
  private calculateSimilarity(text1: string, text2: string): number {
    const words1 = new Set(text1.split(' '));
    const words2 = new Set(text2.split(' '));

    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);

    return intersection.size / union.size;
  }

  /**
   * Clean expired entries
   */
  private cleanExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > this.ttl) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Evict least recently used entries if cache is full
   */
  private evictLRU(): void {
    if (this.cache.size >= this.maxEntries) {
      // Find entry with lowest hits (least recently used)
      let lruKey = '';
      let minHits = Infinity;

      for (const [key, entry] of this.cache.entries()) {
        if (entry.hits < minHits) {
          minHits = entry.hits;
          lruKey = key;
        }
      }

      if (lruKey) {
        this.cache.delete(lruKey);
      }
    }
  }

  /**
   * Store response in cache
   */
  set(text: string, response: any): void {
    this.cleanExpired();

    const normalizedText = this.normalizeText(text);
    const key = this.generateKey(normalizedText);

    // Check if we already have this exact key
    if (this.cache.has(key)) {
      const existing = this.cache.get(key)!;
      existing.response = response;
      existing.timestamp = Date.now();
      existing.hits++;
      return;
    }

    // Evict if necessary
    this.evictLRU();

    // Store new entry
    this.cache.set(key, {
      key,
      normalizedText,
      response,
      timestamp: Date.now(),
      hits: 1
    });
  }

  /**
   * Get cached response if available
   */
  get(text: string): any | null {
    this.cleanExpired();

    const normalizedText = this.normalizeText(text);
    const key = this.generateKey(normalizedText);

    // Try exact match first
    if (this.cache.has(key)) {
      const entry = this.cache.get(key)!;
      entry.hits++;
      return entry.response;
    }

    // Try similarity matching
    for (const entry of this.cache.values()) {
      const similarity = this.calculateSimilarity(normalizedText, entry.normalizedText);
      if (similarity >= this.similarityThreshold) {
        entry.hits++;
        console.log(`Cache hit with ${Math.round(similarity * 100)}% similarity`);
        return entry.response;
      }
    }

    return null;
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getStats(): { size: number; hits: number; oldest: number | null } {
    let totalHits = 0;
    let oldest: number | null = null;

    for (const entry of this.cache.values()) {
      totalHits += entry.hits;
      if (!oldest || entry.timestamp < oldest) {
        oldest = entry.timestamp;
      }
    }

    return {
      size: this.cache.size,
      hits: totalHits,
      oldest
    };
  }
}

// Export singleton instance
export const storyCache = new StoryCache({
  maxEntries: 200, // Store up to 200 different stories
  ttl: 7 * 24 * 60 * 60 * 1000, // 7 days
  similarityThreshold: 0.8 // 80% similarity threshold
});

