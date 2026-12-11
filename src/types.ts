export interface EstimatorRates {
  LABOR_RATE_COMBINED: number;
  RETAIL_FACTOR: number;
  SUBSTRATE_DROP: number;
  V_GROOVE_MULT: number;
  CST_MATERIAL_FLAT_ADDER: number;
  LABOR_PREP_MINS_TIME: number;
  LABOR_MASK_MINS_TIME: number;
  LABOR_PEBBLE_MINS_TIME: number;
  LABOR_GRAIN_MINS_TIME: number;
  LABOR_PAINT_RATE_TIME: number;
  MARKUP_HDU: number;
  MARKUP_CEDAR: number;
  DOUBLE_SIDED_MULT_HDU: number;
  DOUBLE_SIDED_MULT_CEDAR: number;
  SANDMASK_COST: number;
  PMS_ADDER: number;
  VINYL_COST: number;
  ACM_COST: number;
  EYEBOLT_COST: number;
  CNC_HDU_SQFT: number;
  CNC_CEDAR_SQFT: number;
  CNC_DOUBLE_MULT_HDU: number;
  CNC_DOUBLE_MULT_CEDAR: number;
  CST_MATERIAL_DEDUCTION?: number;
  HDU_COSTS: Record<string, number>;
  CEDAR_COSTS: Record<string, number>;
}

export interface EstimatorParams {
  height: number;
  length: number;
  thickness: number;
  quantity: number;
  material: 'HDU' | 'Cedar';
  sides: 'Single' | 'Double';
  texture: 'Smooth' | 'Grain' | 'Pebble';
  edge: 'Square' | 'Beveled' | 'Rounded';
  apply_retail: boolean;
  acm_backer: boolean;
  v_groove: boolean;
  cst_material: boolean;
  use_discount: boolean;
  discount_pct: number;
  mask_percent: number;
  paint_colors: number;
  pms_matches: number;
  white_only: boolean;
  eyebolts: number;
  vinyl_sqft: number;
  extras_desc: string;
  extras_cost: number;
  extras_mode: 'Integrated' | 'Separate';
}

export interface EstimateResult {
  unitPrice: number;
  totalPrice: number;
  shipWeight: number;
  shipDims: string;
  packType: string;
  carrierRec: string;
  workList: string[];
}

export interface ColorPlane {
  name: string;
  hex: string;
  originalHex?: string;
  depth: number;
  render: boolean;
  keyVisible: boolean;
  outerPerim: boolean;
  profile: 'flat' | 'round' | 'prismatic';
  isPrintedDec?: boolean;
}

export type OuterEdgeProfile = 'none' | 'chamfer' | 'roundover';

export interface SelectedAttachmentState {
  name: string;
  isGLB: boolean;
  mirrorX: boolean;
  mirrorY: boolean;
  mirrorZ: boolean;
}

export interface Customer {
  company: string;
  contacts: string[];
  email: string;
  terms: string;
}

export interface QuoteLineItem {
  id: string;
  desc: string;
  qty: number;
  price: number;
  subtotal: number;
  sourceSignName?: string;
  imagePreview?: string;
}

export interface QuoteData {
  version: string;
  estimateNumber: string;
  date: string;
  client: string;
  contact: string;
  project: string;
  email: string;
  terms: string;
  items: QuoteLineItem[];
  shipping: {
    enabled: boolean;
    description: string;
    price: number;
  };
  tax: {
    applied: boolean;
    rate: number;
  };
  imagePreview?: string;
  images?: string[];
  logoPreview?: string;
}

export interface SupportBarRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

