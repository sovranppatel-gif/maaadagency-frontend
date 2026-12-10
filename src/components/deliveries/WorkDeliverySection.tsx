"use client";
import { useCallback,useEffect,useState } from "react";
import Link from "next/link";
import { getDeliveryWork,getDeliveryStats,label,type DeliveryRecord,type DeliveryWorkContext,type DeliveryStats } from "@/lib/api/deliveries";
import { ScheduleDeliveryModal } from "./ScheduleDeliveryModal";
import { formatDateTime } from "@/lib/format";
import { useLiveSync } from "@/lib/live-sync";
export function WorkDeliverySection({workId}:{workId:string}) {
  const [work,setWork]=useState<DeliveryWorkContext|null>(null);const [records,setRecords]=useState<DeliveryRecord[]>([]);const [open,setOpen]=useState(false);const [error,setError]=useState("");
  const load=useCallback(async()=>{const result=await getDeliveryWork(workId);setWork(result.work);setRecords(result.deliveries);},[workId]);
  useEffect(()=>{let active=true;getDeliveryWork(workId).then((result)=>{if(active){setWork(result.work);setRecords(result.deliveries);}}).catch((reason)=>{if(active)setError(reason instanceof Error?reason.message:"Delivery unavailable");});return()=>{active=false;};},[workId]);
  useLiveSync(["deliveries","works","feedback"],()=>{void load().catch(()=>{});});
  return <section className="space-y-3 rounded-xl border border-border bg-surface p-4"><div className="flex justify-between gap-3"><h2 className="font-bold">Client Delivery</h2><button className="rounded-lg border border-border px-3 py-2 text-xs font-bold" onClick={()=>setOpen(true)}>Schedule Delivery</button></div>{error&&<p role="alert" className="text-sm text-danger">{error}</p>}{work&&<><p className="text-sm">Internal {work.status} · Production {!work.workflowType.includes("PRINTING")?"Not applicable":work.productionReadiness?"Ready":"Not fully ready"} · Delivery {label(work.summary.status)} · Verified progress {work.summary.progress}%</p><progress className="w-full" max={100} value={work.summary.progress}/>{work.summary.items.map((item)=><p key={item.printingItemId} className="text-xs">{item.productName} · Required {item.orderedQuantity} · Usable {item.usableQuantity} · Verified delivered {item.deliveredQuantity} · Remaining {item.remainingQuantity}</p>)}{work.summary.locations.map((location)=><p className="text-xs" key={location.locationId}>{location.locationName} · {location.handoverStatus?label(location.handoverStatus):location.delivered?"Handover verified":"Handover pending"} · Installation {label(location.installationStatus)}</p>)}<p className="text-xs text-muted">Display handover and campaign expiry remain independent. Open a delivery to review private evidence, acknowledgement and attempt history.</p></>}{records.map((record)=><Link key={record.id} href={`/master-admin/deliveries/${record.id}`} className="block rounded-lg border border-border p-3 text-xs"><b>{record.code}</b> · {label(record.status)} · {record.employeeName || "Unassigned"} · Scheduled {formatDateTime(record.scheduledAt || "")} · Actual {formatDateTime(record.actualAt || "")} · Verification {record.verificationStatus}{record.acknowledgement&&<p>Client acknowledgement: {record.acknowledgement.reference}</p>}</Link>)}{open&&<ScheduleDeliveryModal workId={work?.id || workId} open onClose={()=>setOpen(false)} onSaved={load}/>}</section>;
}
export function DeliveryDashboardIndicators() {
  const [stats,setStats]=useState<DeliveryStats|null>(null);
  useEffect(()=>{let active=true;getDeliveryStats().then((result)=>{if(active)setStats(result);}).catch(()=>{});return()=>{active=false;};},[]);
  useLiveSync(["deliveries","works","feedback"],()=>{getDeliveryStats().then(setStats).catch(()=>{});});
  if(!stats)return null;
  return <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{[["Ready for Delivery",stats.byStatus.READY_FOR_DELIVERY || 0],["Scheduled Today",stats.scheduledToday],["Pending Verification",stats.pendingVerification],["Overdue Deliveries",stats.overdue],["Recently Delivered",stats.recentlyDelivered]].map(([name,value])=><Link href="/master-admin/deliveries" className="rounded-xl border border-border bg-surface p-3" key={name}><p className="text-xs text-muted">{name}</p><b className="text-lg">{value}</b></Link>)}</div>;
}
