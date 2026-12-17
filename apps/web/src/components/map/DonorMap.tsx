'use client';

import React, { useEffect, useRef } from 'react';
import { formatBloodGroup, type BloodGroup } from '@raktmitra/shared';

export interface CoarseDonorMapItem {
  donorId: string;
  displayName: string;
  bloodGroup: BloodGroup;
  city: string;
  areaLabel: string;
  coarseLatitude: number;
  coarseLongitude: number;
  isAvailable: boolean;
  eligibilityStatus: string;
  distanceKm: number;
}

interface DonorMapProps {
  center: [number, number];
  donors: CoarseDonorMapItem[];
}

export function DonorMap({ center, donors }: DonorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);

  useEffect(() => {
    let active = true;
    let layerGroup: import('leaflet').LayerGroup | null = null;

    async function renderMap() {
      if (!containerRef.current) return;
      const L = (await import('leaflet')).default;
      if (!active || !containerRef.current) return;

      if (!mapRef.current) {
        mapRef.current = L.map(containerRef.current, {
          center,
          zoom: 12,
          scrollWheelZoom: false,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 18,
        }).addTo(mapRef.current);
      } else {
        mapRef.current.setView(center, 12);
      }

      layerGroup = L.layerGroup().addTo(mapRef.current);

      donors.forEach((d) => {
        // Draw a ~1km privacy-preserving approximate zone circle rather than an exact house pin
        const circle = L.circle([d.coarseLatitude, d.coarseLongitude], {
          radius: 900,
          color: d.isAvailable ? '#B91C1C' : '#64748B',
          fillColor: d.isAvailable ? '#EF4444' : '#94A3B8',
          fillOpacity: 0.25,
          weight: 2,
        });

        circle.bindPopup(
          `<div style="font-family:system-ui,sans-serif;min-width:160px">
            <strong>${d.displayName}</strong><br/>
            <span style="color:#B91C1C;font-weight:700">${formatBloodGroup(d.bloodGroup)}</span> • ${
              d.isAvailable ? 'Available' : 'Unavailable'
            }<br/>
            <span>Approx. Area: ${d.areaLabel}, ${d.city}</span><br/>
            <small>Exact address hidden for privacy</small>
          </div>`,
        );

        circle.addTo(layerGroup!);
      });
    }

    void renderMap();

    return () => {
      active = false;
      if (layerGroup) {
        layerGroup.clearLayers();
      }
    };
  }, [center, donors]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
      <div ref={containerRef} className="h-[380px] w-full" />
      <div className="border-t border-slate-200 bg-white/90 px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/90 dark:text-slate-400">
        OpenStreetMap Coarse Privacy View: Shaded ~1 km zones indicate approximate donor neighborhoods. Exact street locations and phone numbers remain protected.
      </div>
    </div>
  );
}
