export type UserRole = 'gestor' | 'tecnico';

export type KnownBrand =
  | 'Haier'
  | 'Haice'
  | 'Hitachi'
  | 'Keyter'
  | 'CIAT'
  | 'Hoval'
  | 'Hidros'
  | 'Intarcom'
  | 'Candy'
  | 'O2'
  | 'EMICON'
  | 'Ciatesa'
  | 'Sharp';

export type Brand = KnownBrand | (string & {});

export type KnownEquipmentType =
  | 'Split/Multisplit'
  | 'VRF/VRV'
  | 'Bomba de Calor'
  | 'Chiller'
  | 'Rooftop'
  | 'UTA'
  | 'Caldeira/Térmico'
  | 'Desumidificador'
  | 'Refrigeração Industrial';

export type EquipmentType = KnownEquipmentType | (string & {});

export type ServiceType =
  | 'Em Garantia'
  | 'Fora de Garantia / Orçamento'
  | 'Arranque / Comissionamento';

export type OrderStatus =
  | 'Novo'
  | 'Agendado'
  | 'Em Diagnóstico'
  | 'Aguarda Peça'
  | 'Concluído';

export type OrderPriority = 'Normal' | 'Urgente';

export type SchedulePeriod = 'Manhã' | 'Manhã/Tarde' | 'Tarde';

export const SCHEDULE_PERIODS: SchedulePeriod[] = ['Manhã', 'Manhã/Tarde', 'Tarde'];

export type TechnicianScheduleBlockType =
  | 'Nota Pessoal'
  | 'Férias / Ausência'
  | 'Formação'
  | 'Oficina / Viatura'
  | 'Outra';

export type ScheduleBlockPeriod = SchedulePeriod | 'Dia Todo';

export interface TechnicianScheduleNote {
  id: string;
  technicianId: string;
  date: string;
  period: ScheduleBlockPeriod;
  type: TechnicianScheduleBlockType;
  title: string;
  notes?: string;
  visibleToManager: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ChecklistResult = 'Conforme' | 'Não Conforme' | 'N/A';

export type FluorinatedGasType =
  | 'R32'
  | 'R410A'
  | 'R134a'
  | 'R454B'
  | 'R407C'
  | 'R290'
  | 'Sem Intervenção';

export interface Technician {
  id: string;
  name: string;
  phone: string;
  certNumber: string; // Certificação Gases Fluorados (CENTERM / APA)
  email?: string;
  pin?: string;
  signatureDataUrl?: string;
}

export interface CustomerInfo {
  name: string;
  address: string;
  postalCode: string;
  district?: string;
  city: string;
  phone: string;
  email: string;
  siteContact: string;
}

export interface EquipmentInfo {
  brand: Brand;
  type: EquipmentType;
  indoorModel: string;
  outdoorModel: string;
  serialNumber: string;
  purchaseDate: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  status: ChecklistResult;
  notes: string;
}

export interface FluorinatedGasLog {
  applicable: boolean;
  gasType: FluorinatedGasType;
  chargedKg: string;
  recoveredKg: string;
  leakTestPassed: boolean;
}

export interface ServicePart {
  id: string;
  description: string;
  manufacturerRef: string;
  quantity: number;
}

export interface ServicePhotos {
  nameplate?: string; // Chapa de Características
  invoice?: string; // Fatura / Comprovativo de Compra
  fault?: string; // Avaria / Instalação
}

export type RequestedPartStatus =
  | 'Pedida ao Dept. Peças'
  | 'Pronta para Levantamento'
  | 'Entregue ao Técnico'
  | 'Aplicada na OT'
  | 'Para Devolver ao Dept. Peças'
  | 'Devolvida ao Dept. Peças';

export const REQUESTED_PART_STATUSES: RequestedPartStatus[] = [
  'Pedida ao Dept. Peças',
  'Pronta para Levantamento',
  'Entregue ao Técnico',
  'Aplicada na OT',
  'Para Devolver ao Dept. Peças',
  'Devolvida ao Dept. Peças',
];

export interface WorkOrderRequestedPart {
  id: string;
  requisitionNumber: string;
  description: string;
  manufacturerRef: string;
  quantity: number;
  status: RequestedPartStatus;
  notes?: string;
  returnReason?: string;
  updatedAt: string;
}

export type FieldOutcome = 'Concluída' | 'Pendente - Aguarda Peça';

export type ClientPresence = 'Sim' | 'Não' | 'Por Telemóvel';

export type Save21WorkCategory =
  | 'Reparação em Garantia'
  | 'Reparação FORA da Garantia'
  | 'Arranque do Equipamento'
  | 'Montagem/Instalação'
  | 'Manutenção'
  | 'Avaliação de Obra';

export type KnownIndoorSpareType =
  | 'Placa Eletrónica'
  | 'Motor Ventilador'
  | 'Turbina Ventilador'
  | 'Sonda Bateria e Ambiente'
  | 'Painel Recetor LED';

export type IndoorSpareType = KnownIndoorSpareType | (string & {});

export type KnownOutdoorSpareType =
  | 'Placa de Comando'
  | 'Placa Inverter'
  | 'Motor Ventilador'
  | 'Cabeçote Válvula Expansora'
  | 'Válvula Expansora'
  | 'Compressor'
  | 'Sondas';

export type OutdoorSpareType = KnownOutdoorSpareType | (string & {});

export interface ReportedEquipmentLine {
  model: string;
  serialNumber: string;
}

export interface ServiceReport {
  actionDate?: string;
  siteName?: string;
  clientPresentAtSite?: ClientPresence;
  workCategory?: Save21WorkCategory;
  startedAt?: string;
  arrivalTime?: string;
  departureTime?: string;
  actionDurationHours?: string;
  distanceKm?: number;
  warrantyValidation: 'Elegível' | 'Não Elegível';
  warrantyJustification: string;
  confirmedSerialNumber: string;
  confirmedErrorCode: string;
  reportedEquipments?: ReportedEquipmentLine[];
  sparesIndoor?: IndoorSpareType[];
  sparesOutdoor?: OutdoorSpareType[];
  checklist: ChecklistItem[];
  fluorinatedGas: FluorinatedGasLog;
  photos: ServicePhotos;
  parts: ServicePart[];
  outcome: FieldOutcome;
  observations?: string;
  technicalNotes: string;
  technicianSignatureDataUrl?: string;
  clientSignatureDataUrl?: string;
  clientSignerName: string;
  completedAt?: string;
}

export type BillingStatus = 'Rascunho' | 'Emitida' | 'Faturada';

export type BillingUnit = 'h' | 'km' | 'un' | 'kg' | 'serv';

export type BillingCategory =
  | 'Mão de Obra Técnica AVAC'
  | 'Deslocação de Viatura Técnica'
  | 'Peças e Materiais de Reparação';

export const BILLING_CATEGORIES: BillingCategory[] = [
  'Mão de Obra Técnica AVAC',
  'Deslocação de Viatura Técnica',
  'Peças e Materiais de Reparação',
];

export interface BillingLineItem {
  id: string;
  category?: BillingCategory;
  description: string;
  reference?: string;
  unit: BillingUnit;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  vatRate: number;
}

export interface BillingSheet {
  billingNumber: string;
  issueDate: string;
  status: BillingStatus;
  billToName: string;
  billToNif: string;
  billToAddress: string;
  billToPostalCode: string;
  billToCity: string;
  billToEmail: string;
  purchaseOrderRef?: string;
  paymentTerms: string;
  notes: string;
  lines: BillingLineItem[];
  updatedAt: string;
}

export interface WorkOrder {
  id: string;
  orderNumber: string;
  processRef: string;
  status: OrderStatus;
  priority: OrderPriority;
  serviceType: ServiceType;
  customer: CustomerInfo;
  equipment: EquipmentInfo;
  reportedFault: string;
  reportedErrorCode: string;
  technicianId: string;
  additionalTechnicianIds?: string[];
  scheduledDate: string;
  scheduledPeriod: SchedulePeriod;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  lastModifiedBy?: string;
  requestedParts?: WorkOrderRequestedPart[];
  report?: ServiceReport;
  billing?: BillingSheet;
}

export type NotificationKind =
  | 'nova_ot'
  | 'reatribuida'
  | 'reagendada'
  | 'urgente'
  | 'ot_concluida'
  | 'aguarda_peca'
  | 'peca_devolucao'
  | 'conflito_agenda';

export interface TechnicianNotification {
  id: string;
  technicianId: string;
  recipientRole?: 'tecnico' | 'gestor';
  actorName?: string;
  orderId: string;
  orderNumber: string;
  processRef: string;
  customerName: string;
  equipmentSummary: string;
  scheduledDate: string;
  scheduledPeriod: SchedulePeriod;
  kind: NotificationKind;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface CatalogPart {
  id: string;
  description: string;
  reference: string;
  unit: BillingUnit;
  unitPrice: number;
}

export interface PricingCatalog {
  laborHourlyRate: number;
  travelPerKmRate: number;
  travelFixedRate: number;
  gasRatesPerKg: Record<string, number>;
  commonParts: CatalogPart[];
  partsDepartmentEmail?: string;
  updatedAt: string;
}

export interface ManagerProfile {
  id: string;
  name: string;
  roleTitle: string;
  email: string;
  pin: string;
}

export type PublicManagerProfile = Omit<ManagerProfile, 'pin'>;

export interface AuthSession {
  role: UserRole;
  userName: string;
  technicianId?: string;
  managerId?: string;
  isDemo?: boolean;
}

export const BRANDS: KnownBrand[] = [
  'Haier',
  'Haice',
  'Hitachi',
  'Keyter',
  'CIAT',
  'Hoval',
  'Hidros',
  'Intarcom',
  'Candy',
  'O2',
  'EMICON',
  'Ciatesa',
  'Sharp',
];

export const EQUIPMENT_TYPES: KnownEquipmentType[] = [
  'Split/Multisplit',
  'VRF/VRV',
  'Bomba de Calor',
  'Chiller',
  'Rooftop',
  'UTA',
  'Caldeira/Térmico',
  'Desumidificador',
  'Refrigeração Industrial',
];

export const SERVICE_TYPES: ServiceType[] = [
  'Em Garantia',
  'Fora de Garantia / Orçamento',
  'Arranque / Comissionamento',
];

export const ORDER_STATUSES: OrderStatus[] = [
  'Novo',
  'Agendado',
  'Em Diagnóstico',
  'Aguarda Peça',
  'Concluído',
];

export const GAS_TYPES: FluorinatedGasType[] = [
  'R32',
  'R410A',
  'R134a',
  'R454B',
  'R407C',
  'R290',
  'Sem Intervenção',
];

export const DEFAULT_CHECKLIST_ITEMS: Array<{ id: string; label: string }> = [
  { id: 'pressures', label: 'Pressões frigoríficas (alta / baixa / sobreaquecimento)' },
  { id: 'electrical', label: 'Alimentação e consumos elétricos (tensão, intensidade, terra)' },
  { id: 'comms', label: 'Comunicação e sondas de temperatura / pressão' },
  { id: 'drainage', label: 'Drenagem e evacuação de condensados' },
  { id: 'filters', label: 'Estado de filtros, permutadores e ventiladores' },
  { id: 'controls', label: 'Parâmetros de controlo e setpoints de funcionamento' },
];

export const CLIENT_PRESENCE_OPTIONS: ClientPresence[] = ['Sim', 'Não', 'Por Telemóvel'];

export const SAVE21_WORK_CATEGORIES: Save21WorkCategory[] = [
  'Reparação em Garantia',
  'Reparação FORA da Garantia',
  'Arranque do Equipamento',
  'Montagem/Instalação',
  'Manutenção',
  'Avaliação de Obra',
];

export const INDOOR_SPARES_OPTIONS: KnownIndoorSpareType[] = [
  'Placa Eletrónica',
  'Motor Ventilador',
  'Turbina Ventilador',
  'Sonda Bateria e Ambiente',
  'Painel Recetor LED',
];

export const OUTDOOR_SPARES_OPTIONS: KnownOutdoorSpareType[] = [
  'Placa de Comando',
  'Placa Inverter',
  'Motor Ventilador',
  'Cabeçote Válvula Expansora',
  'Válvula Expansora',
  'Compressor',
  'Sondas',
];

