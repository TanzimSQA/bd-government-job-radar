import fs from 'node:fs';
import path from 'node:path';
import type { SourceCategory, SourceConfig, SourceRegistryFile } from '../types.js';
import { SourceRegistryFileSchema } from '../validators/schemas.js';

export class SourceRegistry {
  private readonly filePath: string;
  private registry: SourceRegistryFile;

  constructor(filePath = './config/sources.json') {
    this.filePath = path.resolve(filePath);
    this.registry = this.load();
  }

  private load(): SourceRegistryFile {
    const raw = fs.readFileSync(this.filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return SourceRegistryFileSchema.parse(parsed);
  }

  reload(): void {
    this.registry = this.load();
  }

  getAll(): SourceConfig[] {
    return [...this.registry.sources].sort((a, b) => a.priority - b.priority);
  }

  getActive(): SourceConfig[] {
    return this.getAll().filter((s) => s.active);
  }

  getById(id: string): SourceConfig | undefined {
    return this.registry.sources.find((s) => s.id === id);
  }

  getByCategory(category: SourceCategory): SourceConfig[] {
    return this.getAll().filter((s) => s.category === category);
  }

  getMetadata(): { version: string; timezone: string; updatedAt: string; total: number; active: number } {
    return {
      version: this.registry.version,
      timezone: this.registry.timezone,
      updatedAt: this.registry.updatedAt,
      total: this.registry.sources.length,
      active: this.getActive().length,
    };
  }
}
