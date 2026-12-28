export type SourceUrl = string;

export interface TimelineEvent {
  date: string;
  time?: string;
  event: string;
  sources: SourceUrl[];
}

export interface LabSample {
  report: string;
  report_type: string;
  report_origin: string;
  sample_date: string;
  sample_time: string;
  station: string;
  station_code: string | null;
  ph: string | null;
  conductivity_uS_cm: string | null;
  sulfate_mg_l: string | null;
  manganese_mg_l: string | null;
  copper_mg_l: string | null;
  iron_mg_l: string | null;
  arsenic_mg_l: string | null;
  cadmium_mg_l: string | null;
  zinc_mg_l: string | null;
  aluminum_mg_l: string | null;
  selenium_mg_l: string | null;
  report_issued: string;
  pdf_url: string;
}

export interface Fact {
  fact: string;
  as_of?: string;
  source: SourceUrl;
}

export interface IrrigationResult {
  parameter: string;
  above_limit: number;
  samples: number | null;
  median_mg_l: string | null;
  limit_mg_l: string;
}

export interface IrrigationMonitoring {
  report: string;
  source: SourceUrl;
  sampled_from: string;
  sampled_to: string;
  points: number;
  intakes_measured: number;
  intakes_total: number;
  results: IrrigationResult[];
  notes: string[];
}

export interface OpenDataSource {
  name: string;
  institution: string;
  url: string;
  http_status: number;
  format: string;
  update_frequency: string;
  integration_notes: string;
}

export interface EmergencyData {
  metadata: {
    title: string;
    last_updated: string;
    timezone: string;
    status: string;
    summary: string;
    sources_index: Record<string, string>;
    disclaimer: string;
  };
  timeline: TimelineEvent[];
  affected_areas: {
    origin: {
      site: string;
      commune: string;
      region: string;
      coordinates: { lat: number; lon: number; source: string };
    };
    watercourses: { name: string; role: string }[];
    communes: { name: string; impact: string }[];
    administrative_declarations: {
      measure: string;
      date: string;
      sources: string[];
    }[];
    dga_monitoring_stations: {
      cod_bna: string;
      name: string;
      type: string;
      commune: string;
      status_in_registry: string;
      lat: number;
      lon: number;
    }[];
    dga_station_registry_note: string;
  };
  measurements_and_impacts: {
    drinking_water: { status: string; facts: Fact[]; gaps: string[] };
    river_water_quality: {
      official_source: string;
      note: string;
      samples: LabSample[];
      irrigation_monitoring: IrrigationMonitoring;
      other_reported_measurements: Fact[];
      discrepancy: string;
    };
    agriculture: { facts: Fact[]; gaps: string[] };
    coastal_ecosystem: { facts: Fact[]; gaps: string[] };
    economy: { facts: Fact[]; gaps: string[] };
  };
  open_data_sources: OpenDataSource[];
}

export type LabNumericField =
  | "ph"
  | "conductivity_uS_cm"
  | "sulfate_mg_l"
  | "manganese_mg_l"
  | "copper_mg_l"
  | "iron_mg_l"
  | "arsenic_mg_l"
  | "cadmium_mg_l"
  | "zinc_mg_l"
  | "aluminum_mg_l"
  | "selenium_mg_l";
