"use client";
import type {FormEvent,ReactNode} from "react";
import { useDirectory } from "@/lib/directory";
export const feedbackInput="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";
export const feedbackButton="rounded-lg border border-border px-3 py-2 text-xs font-bold disabled:opacity-40";
export const feedbackBox="space-y-3 rounded-xl border border-border bg-surface p-4";
export const localCallTime=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
export function EmployeeOptions({salesOnly=false}:{salesOnly?:boolean}) {const {employees}=useDirectory();return <>{employees.filter((employee)=>employee.isActive!==false&&(!salesOnly||employee.department==="Sales")).map((employee)=><option key={employee.id} value={employee.id}>{employee.name}</option>)}</>;}
export function FeedbackForm({children,onSubmit,className="space-y-3"}:{children:ReactNode;onSubmit:(data:FormData)=>Promise<void>;className?:string}) {function send(event:FormEvent<HTMLFormElement>){event.preventDefault();void onSubmit(new FormData(event.currentTarget));}return <form className={className} onSubmit={send}>{children}</form>;}
export function formText(data:FormData,key:string){return String(data.get(key)||"").trim();}
export function formDate(data:FormData,key:string){const value=formText(data,key);return value?new Date(value).toISOString():undefined;}
