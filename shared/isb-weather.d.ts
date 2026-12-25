export interface Conditions {t:number;tempC:number;cloud:number;windMps:number;windDir:number;wx:string;precipMmH:number;snowMmH:number;/** when the forecast was made, if the source says */issued?:number;source?:string}
export const provider:string;
export const fallbackProvider:string;
export function normalize(data:unknown):Conditions;
export function forecastHours(data:unknown,now?:number):Conditions[];
export function hourAt(hours:Conditions[],now?:number):Conditions|undefined;
