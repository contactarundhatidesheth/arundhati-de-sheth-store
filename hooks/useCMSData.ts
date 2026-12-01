import { useState, useEffect } from 'react';
import { Database } from '@/lib/db';

const defaultData: Database = {
  products: [],
  catalogues: [],
  blogs: [],
  testimonials: [],
  timelineEvents: [],
  pageSections: [],
  youtubeVideos: [],
  seenOnFeatures: [],
  analytics: {
    visitors: 0,
    whatsappClicks: 0,
    productViews: {},
    dailyVisitors: {},
    referrers: {}
  }
};

let cachedCMSData: Database | null = null;
let cachedAt = 0;
let inFlightRequest: Promise<Database> | null = null;
const CACHE_TTL_MS = 60 * 1000;

export function useCMSData() {
  const [data, setData] = useState<Database>(cachedCMSData || defaultData);
  const [loading, setLoading] = useState(!cachedCMSData);

  useEffect(() => {
    let active = true;
    const now = Date.now();
    if (cachedCMSData && now - cachedAt < CACHE_TTL_MS) {
      setData(cachedCMSData);
      setLoading(false);
      return;
    }

    if (!inFlightRequest) {
      inFlightRequest = fetch('/api/db')
        .then(res => res.json())
        .then(json => {
          if (json && !json.error) {
            cachedCMSData = json;
            cachedAt = Date.now();
          }
          inFlightRequest = null;
          return json;
        })
        .catch(err => {
          inFlightRequest = null;
          throw err;
        });
    }

    inFlightRequest
      .then((json: any) => {
        if (active && json && !json.error) {
          setData(json);
          setLoading(false);
        }
      })
      .catch(err => {
        console.error('Failed to load CMS data', err);
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, []);

  return { data, loading };
}
