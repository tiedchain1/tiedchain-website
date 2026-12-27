export type Plan = 'starter'|'professional'|'business';
export const plans: {id: Plan;name:string;cents:number;subtitle:string;features:string[]}[];
export const events: Record<string,string>;
export function dayKey(date?:Date):string;
