import { ChartData, KundliProfile, PredictionRule } from '../types';

const API_BASE_URL = 'http://localhost:3000/api'; // Or your FastAPI backend URL

export class AstroApiClient {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  async getKundlis(): Promise<KundliProfile[]> {
    try {
      const res = await fetch(`${this.baseUrl}/kundli`);
      if (!res.ok) throw new Error('Failed to fetch kundlis');
      return await res.json();
    } catch (e) {
      console.warn('API fetch fallback:', e);
      return [];
    }
  }

  async generateChart(kundliId: string, houseSystem: 'P' | 'W' = 'P'): Promise<ChartData | null> {
    try {
      const res = await fetch(`${this.baseUrl}/chart/${kundliId}?house_system=${houseSystem}`);
      if (!res.ok) throw new Error('Failed to fetch chart');
      return await res.json();
    } catch (e) {
      console.warn('Chart fetch fallback:', e);
      return null;
    }
  }

  async evaluateRules(chartData: any): Promise<any[]> {
    try {
      const res = await fetch(`${this.baseUrl}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chart_data: chartData }),
      });
      if (!res.ok) throw new Error('Evaluation failed');
      return await res.json();
    } catch (e) {
      console.warn('Evaluation fallback:', e);
      return [];
    }
  }
}

export const astroApi = new AstroApiClient();
