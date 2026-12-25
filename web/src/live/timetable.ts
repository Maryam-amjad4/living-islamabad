export type Segment = [number,number,number,number,number,number];
export type Path = [number,number,number][];
export type Book = {days:Record<string,string[]>;trips:[string,string,string,Segment[]][];paths:Record<string,Path>;end:string;bounds:{north:number;south:number;east:number;west:number}};
const numbers=(row:unknown,n:number)=>Array.isArray(row)&&row.length>=n&&row.every(Number.isFinite);

/** A timetable that can be drawn. Anything else is refused whole, so a bad download never replaces a good one. */
export function validBook(d:any):d is Book {
  return !!d&&/^\d{4}-\d\d-\d\d$/.test(d.end)&&!!d.days&&!!d.paths&&!!d.bounds
    &&['north','south','east','west'].every(k=>Number.isFinite(d.bounds[k]))
    &&Array.isArray(d.trips)&&d.trips.length>0&&d.trips.length<20000
    &&Object.values(d.paths).every(p=>Array.isArray(p)&&p.length>1&&p.every(q=>numbers(q,3)))
    &&d.trips.every((t:any)=>Array.isArray(t)&&typeof t[0]==='string'&&Object.hasOwn(d.paths,t[1])&&Array.isArray(d.days[t[2]])
      &&Array.isArray(t[3])&&t[3].length>0&&t[3].every((s:unknown)=>numbers(s,5)));
}
export const daysLeft=(day:string,end:string)=>Math.round((Date.parse(end)-Date.parse(day))/86400000);
/** What to tell a visitor as the published timetable runs out. */
export function expiry(day:string,end:string):string {
  const n=daysLeft(day,end);
  return n<0?'Schedule expired':n===0?'Schedule ends today':n<=3?'Schedule ends in '+n+' day'+(n===1?'':'s'):'';
}
