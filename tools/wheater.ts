import { tool } from "ai";
import {z} from "zod";

type GeoResponse = {
    results?: { 
        name: string; 
        country?: string; 
        latitude: number; 
        longitude: number 
    }[];
};

type ClimaResponse = {
    current: Record<string, string | number>;
    current_units: Record<string, string>;
};

export const climaActual = tool({
    description: "Devuelve el clima actual en una ciudad",
    inputSchema: z.object({
        ciudad: z.string().describe("Nombre de la ciudad, sin el pais. por ejemplo Lima"),
    }),
    execute: async ({ciudad}) => {
        const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
        geoUrl.search = new URLSearchParams({
            name: ciudad,
            count: '1',
            language: 'es',
        }).toString();

        const geoRes = await fetch(geoUrl, {signal: AbortSignal.timeout(10_000)});
        if(!geoRes.ok) return { error: `Error de geocodificación: ${geoRes.status}` };

        const geo = (await geoRes.json()) as GeoResponse;

        const lugar = geo.results?.[0];
        if (!lugar) return { error: `No encontré la ciudad "${ciudad}"` };

        const climaUrl = new URL('https://api.open-meteo.com/v1/forecast');
        climaUrl.search = new URLSearchParams({
            latitude: String(lugar.latitude),
            longitude: String(lugar.longitude),
            current: 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m',
            timezone: 'auto',
        }).toString();

        const climaRes = await fetch(climaUrl, { signal: AbortSignal.timeout(10_000) });
        if (!climaRes.ok) return { error: `Error del clima: ${climaRes.status}` };

        const clima = (await climaRes.json()) as ClimaResponse;

        return {
            ciudad: lugar.name,
            pais: lugar.country,
            actual: clima.current,
            unidades: clima.current_units,
        };
    }
})