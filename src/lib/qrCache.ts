class QrCache {
  private cache: Map<string, NodeJS.Timeout> = new Map();

  isProcessed(qrValue: string): boolean {
    return this.cache.has(qrValue);
  }

  markAsProcessed(qrValue: string): void {
    if (this.cache.has(qrValue)) {
      clearTimeout(this.cache.get(qrValue)!);
    }

    const timeout = setTimeout(() => {
      this.cache.delete(qrValue);
    }, 5 * 60 * 1000);

    this.cache.set(qrValue, timeout);
  }

  remove(qrValue: string): void {
    if (this.cache.has(qrValue)) {
      clearTimeout(this.cache.get(qrValue)!);
      this.cache.delete(qrValue);
    }
  }

  clear(): void {
    for (const timeout of this.cache.values()) {
      clearTimeout(timeout);
    }
    this.cache.clear();
  }
}

export const qrCache = new QrCache();
