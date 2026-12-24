import { PORTUGAL_DISTRICTS } from '../data/portugalLocations';
import { CustomerInfo, WorkOrder } from '../types';

export function formatLocationLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function normalizeLocationText(value: string): string {
  return formatLocationLabel(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const DISTRICT_BY_NORM = new Map<string, string>();
const LOCALITY_TO_DISTRICTS = new Map<string, string[]>();

for (const entry of PORTUGAL_DISTRICTS) {
  DISTRICT_BY_NORM.set(normalizeLocationText(entry.district), entry.district);
  for (const loc of entry.localities) {
    const norm = normalizeLocationText(loc);
    const existing = LOCALITY_TO_DISTRICTS.get(norm);
    if (existing) {
      if (!existing.includes(entry.district)) {
        existing.push(entry.district);
      }
    } else {
      LOCALITY_TO_DISTRICTS.set(norm, [entry.district]);
    }
  }
}

export function normalizeDistrictName(value?: string): string {
  if (!value) return '';
  const clean = formatLocationLabel(value);
  if (!clean) return '';
  return DISTRICT_BY_NORM.get(normalizeLocationText(clean)) ?? clean;
}

export function inferDistrictFromCity(city: string, postalCode?: string): string {
  const normCity = normalizeLocationText(city);
  const cpDigits = (postalCode ?? '').replace(/\D/g, '').slice(0, 4);
  const cpNum = cpDigits.length === 4 ? Number(cpDigits) : NaN;

  if (normCity) {
    const matches = LOCALITY_TO_DISTRICTS.get(normCity);
    if (matches && matches.length === 1) {
      return matches[0];
    }
    if (matches && matches.length > 1 && Number.isFinite(cpNum)) {
      if (cpNum >= 8000 && cpNum <= 8999 && matches.includes('Faro')) return 'Faro';
      if (
        cpNum >= 9000 &&
        cpNum <= 9499 &&
        matches.includes('Região Autónoma da Madeira')
      ) {
        return 'Região Autónoma da Madeira';
      }
      if (
        cpNum >= 9500 &&
        cpNum <= 9999 &&
        matches.includes('Região Autónoma dos Açores')
      ) {
        return 'Região Autónoma dos Açores';
      }
    }
  }

  if (Number.isFinite(cpNum)) {
    if (cpNum >= 1000 && cpNum <= 1999) return 'Lisboa';
    if (cpNum >= 8000 && cpNum <= 8999) return 'Faro';
    if (cpNum >= 9000 && cpNum <= 9499) return 'Região Autónoma da Madeira';
    if (cpNum >= 9500 && cpNum <= 9999) return 'Região Autónoma dos Açores';
  }

  return '';
}

export function getOrderDistrict(order: Pick<WorkOrder, 'customer'>): string {
  const explicit = normalizeDistrictName(order.customer.district);
  if (explicit) return explicit;
  return inferDistrictFromCity(order.customer.city, order.customer.postalCode);
}

export function formatCustomerZoneAndCity(customer: Pick<CustomerInfo, 'city' | 'district' | 'postalCode'>): string {
  const city = formatLocationLabel(customer.city);
  const district =
    normalizeDistrictName(customer.district) ||
    inferDistrictFromCity(customer.city, customer.postalCode);

  if (city && district) {
    if (normalizeLocationText(city) === normalizeLocationText(district)) {
      return district;
    }
    return `${city} (${district})`;
  }
  return city || district || '';
}

function hasDiacriticsOrProperCase(value: string): number {
  let score = 0;
  if (/[\u00C0-\u017F]/.test(value)) score += 2;
  if (/^[A-ZÀ-Ý]/.test(value)) score += 1;
  return score;
}

export function isOrderUnscheduled(
  order: Pick<WorkOrder, 'scheduledDate' | 'status'>
): boolean {
  return !order.scheduledDate?.trim() && order.status !== 'Concluído';
}

export function getOrderLocationLabel(order: Pick<WorkOrder, 'customer'>): string {
  const district = getOrderDistrict(order);
  if (district) return district;
  const city = formatLocationLabel(order.customer.city);
  if (city) return city;
  const postal = formatLocationLabel(order.customer.postalCode);
  if (postal) return `CP ${postal}`;
  return 'Sem Zona Definida';
}

export function getOrderLocationKey(order: Pick<WorkOrder, 'customer'>): string {
  const districtNorm = normalizeLocationText(getOrderDistrict(order));
  if (districtNorm) return `dist:${districtNorm}`;
  const cityNorm = normalizeLocationText(order.customer.city);
  if (cityNorm) return `city:${cityNorm}`;
  const postalNorm = normalizeLocationText(order.customer.postalCode);
  if (postalNorm) return `cp:${postalNorm}`;
  return '__sem_localidade__';
}

export function getOrderLocationSortValue(order: Pick<WorkOrder, 'customer'>): string {
  const district = normalizeLocationText(getOrderDistrict(order));
  const city = normalizeLocationText(order.customer.city);
  const postal = normalizeLocationText(order.customer.postalCode);
  const address = normalizeLocationText(order.customer.address);
  return `${district || city || 'zzz'}|${city || 'zzz'}|${postal}|${address}`;
}

export interface LocationOrderGroup {
  key: string;
  label: string;
  localities: string[];
  orders: WorkOrder[];
  urgentCount: number;
}

export interface LocationSuggestion {
  label: string;
  district: string;
  normalizedKey: string;
  totalOrders: number;
  unscheduledOrders: number;
  isUsedInOrders: boolean;
}

function pickCanonicalLabel(variantCounts: Map<string, number>, fallback: string): string {
  let best = fallback;
  let bestCount = -1;
  let bestScore = -1;

  for (const [label, count] of variantCounts.entries()) {
    const styleScore = hasDiacriticsOrProperCase(label);
    if (count > bestCount || (count === bestCount && styleScore > bestScore)) {
      best = label;
      bestCount = count;
      bestScore = styleScore;
    }
  }

  return best;
}

export function groupOrdersByLocation(orders: WorkOrder[]): LocationOrderGroup[] {
  const map = new Map<
    string,
    {
      key: string;
      labelCounts: Map<string, number>;
      fallbackLabel: string;
      localitiesMap: Map<string, Map<string, number>>;
      orders: WorkOrder[];
      urgentCount: number;
    }
  >();

  for (const order of orders) {
    const key = getOrderLocationKey(order);
    const label = getOrderLocationLabel(order);
    const cityClean = formatLocationLabel(order.customer.city);
    const cityNorm = normalizeLocationText(cityClean);

    let group = map.get(key);
    if (!group) {
      group = {
        key,
        labelCounts: new Map<string, number>(),
        fallbackLabel: label,
        localitiesMap: new Map<string, Map<string, number>>(),
        orders: [],
        urgentCount: 0,
      };
      map.set(key, group);
    }

    group.orders.push(order);
    if (order.priority === 'Urgente') group.urgentCount += 1;
    group.labelCounts.set(label, (group.labelCounts.get(label) ?? 0) + 1);

    if (cityNorm) {
      let locVariants = group.localitiesMap.get(cityNorm);
      if (!locVariants) {
        locVariants = new Map<string, number>();
        group.localitiesMap.set(cityNorm, locVariants);
      }
      locVariants.set(cityClean, (locVariants.get(cityClean) ?? 0) + 1);
    }
  }

  return Array.from(map.values())
    .map((group) => {
      const localities = Array.from(group.localitiesMap.values())
        .map((variants) => pickCanonicalLabel(variants, ''))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, 'pt-PT'));

      return {
        key: group.key,
        label: pickCanonicalLabel(group.labelCounts, group.fallbackLabel),
        localities,
        orders: group.orders.slice().sort((a, b) => {
          if (a.priority === 'Urgente' && b.priority !== 'Urgente') return -1;
          if (b.priority === 'Urgente' && a.priority !== 'Urgente') return 1;
          const cityDiff = formatLocationLabel(a.customer.city).localeCompare(
            formatLocationLabel(b.customer.city),
            'pt-PT'
          );
          if (cityDiff !== 0) return cityDiff;
          return (a.createdAt || '').localeCompare(b.createdAt || '');
        }),
        urgentCount: group.urgentCount,
      };
    })
    .sort((a, b) => {
      if (a.key === '__sem_localidade__' && b.key !== '__sem_localidade__') return 1;
      if (b.key === '__sem_localidade__' && a.key !== '__sem_localidade__') return -1;
      if (a.urgentCount !== b.urgentCount) return b.urgentCount - a.urgentCount;
      if (a.orders.length !== b.orders.length) return b.orders.length - a.orders.length;
      return a.label.localeCompare(b.label, 'pt-PT');
    });
}

export function getLocationSuggestions(
  orders: WorkOrder[],
  query: string,
  selectedDistrict?: string,
  limit = 20
): LocationSuggestion[] {
  const districtClean = normalizeDistrictName(selectedDistrict);
  const districtNorm = normalizeLocationText(districtClean);

  // Contabilizar localidades já usadas nas OTs (filtrando pelo distrito se escolhido)
  const usedMap = new Map<
    string,
    {
      labelCounts: Map<string, number>;
      fallbackLabel: string;
      district: string;
      totalOrders: number;
      unscheduledOrders: number;
    }
  >();

  for (const order of orders) {
    const cleanCity = formatLocationLabel(order.customer.city);
    const norm = normalizeLocationText(cleanCity);
    if (!norm) continue;
    const orderDist = getOrderDistrict(order);
    if (districtNorm && normalizeLocationText(orderDist) !== districtNorm) continue;

    const unscheduled = isOrderUnscheduled(order);
    const existing = usedMap.get(norm);
    if (existing) {
      existing.totalOrders += 1;
      if (unscheduled) existing.unscheduledOrders += 1;
      existing.labelCounts.set(cleanCity, (existing.labelCounts.get(cleanCity) ?? 0) + 1);
    } else {
      const labelCounts = new Map<string, number>();
      labelCounts.set(cleanCity, 1);
      usedMap.set(norm, {
        labelCounts,
        fallbackLabel: cleanCity,
        district: orderDist || districtClean,
        totalOrders: 1,
        unscheduledOrders: unscheduled ? 1 : 0,
      });
    }
  }

  const usedSuggestions: LocationSuggestion[] = Array.from(usedMap.entries()).map(
    ([norm, info]) => ({
      label: pickCanonicalLabel(info.labelCounts, info.fallbackLabel),
      district: info.district,
      normalizedKey: norm,
      totalOrders: info.totalOrders,
      unscheduledOrders: info.unscheduledOrders,
      isUsedInOrders: true,
    })
  );

  const usedKeys = new Set(usedSuggestions.map((s) => `${s.normalizedKey}|${normalizeLocationText(s.district)}`));
  const usedNormOnly = new Set(usedSuggestions.map((s) => s.normalizedKey));

  const catalogEntries: LocationSuggestion[] = [];
  if (districtClean) {
    const districtData = PORTUGAL_DISTRICTS.find(
      (d) => normalizeLocationText(d.district) === districtNorm
    );
    for (const loc of districtData?.localities ?? []) {
      const norm = normalizeLocationText(loc);
      if (usedNormOnly.has(norm)) continue;
      catalogEntries.push({
        label: loc,
        district: districtData!.district,
        normalizedKey: norm,
        totalOrders: 0,
        unscheduledOrders: 0,
        isUsedInOrders: false,
      });
    }
  } else {
    for (const d of PORTUGAL_DISTRICTS) {
      for (const loc of d.localities) {
        const norm = normalizeLocationText(loc);
        const composite = `${norm}|${normalizeLocationText(d.district)}`;
        if (usedKeys.has(composite)) continue;
        catalogEntries.push({
          label: loc,
          district: d.district,
          normalizedKey: norm,
          totalOrders: 0,
          unscheduledOrders: 0,
          isUsedInOrders: false,
        });
      }
    }
  }

  const qNorm = normalizeLocationText(query);

  if (!qNorm) {
    const sortedUsed = usedSuggestions.slice().sort((a, b) => {
      if (a.unscheduledOrders !== b.unscheduledOrders) {
        return b.unscheduledOrders - a.unscheduledOrders;
      }
      if (a.totalOrders !== b.totalOrders) return b.totalOrders - a.totalOrders;
      return a.label.localeCompare(b.label, 'pt-PT');
    });

    if (districtClean) {
      // Quando há distrito escolhido, mostrar todas as localidades desse distrito (ordenadas)
      return [...sortedUsed, ...catalogEntries];
    }

    if (sortedUsed.length >= limit) {
      return sortedUsed.slice(0, limit);
    }
    return [...sortedUsed, ...catalogEntries].slice(0, limit);
  }

  const scoreMatch = (item: LocationSuggestion): number => {
    if (item.normalizedKey.startsWith(qNorm)) return 0;
    if (item.normalizedKey.includes(qNorm)) return 1;
    return 2;
  };

  const matchedUsed = usedSuggestions
    .filter(
      (item) =>
        item.normalizedKey.includes(qNorm) ||
        normalizeLocationText(item.district).includes(qNorm)
    )
    .sort((a, b) => {
      const sDiff = scoreMatch(a) - scoreMatch(b);
      if (sDiff !== 0) return sDiff;
      if (a.totalOrders !== b.totalOrders) return b.totalOrders - a.totalOrders;
      return a.label.localeCompare(b.label, 'pt-PT');
    });

  const matchedCatalog = catalogEntries
    .filter((item) => item.normalizedKey.includes(qNorm))
    .sort((a, b) => {
      const sDiff = scoreMatch(a) - scoreMatch(b);
      if (sDiff !== 0) return sDiff;
      return a.label.localeCompare(b.label, 'pt-PT');
    });

  const combined = [...matchedUsed, ...matchedCatalog];
  return districtClean ? combined : combined.slice(0, limit);
}
