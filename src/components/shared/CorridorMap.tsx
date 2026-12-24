import React from 'react';
import type { TrackingSource } from '../../types';
import { EasternAfricaMap } from './EasternAfricaMap';

interface CorridorMapProps {
  originCountry?: string;
  originCity?: string;
  destinationCountry?: string;
  destinationCity?: string;
  lastLocation?: string;
  trackingSource?: TrackingSource;
  shipmentStatus?: string;
}

export const CorridorMap: React.FC<CorridorMapProps> = ({
  originCountry,
  originCity,
  destinationCountry,
  destinationCity,
  lastLocation,
  trackingSource = 'operational_update',
  shipmentStatus,
}) => (
  <EasternAfricaMap
    mode={originCity || destinationCity ? 'shipment' : 'network'}
    heightClass="h-[400px]"
    originCountry={originCountry}
    originCity={originCity}
    destinationCountry={destinationCountry}
    destinationCity={destinationCity}
    lastLocation={lastLocation}
    trackingSource={trackingSource}
    shipmentStatus={shipmentStatus}
  />
);
