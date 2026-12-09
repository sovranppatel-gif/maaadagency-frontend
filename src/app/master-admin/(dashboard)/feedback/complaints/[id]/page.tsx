"use client";
import { use } from "react";
import { ComplaintDetail } from "@/components/feedback/ComplaintDetail";
export default function ComplaintDetailPage({params}:{params:Promise<{id:string}>}){const {id}=use(params);return <ComplaintDetail id={id} admin/>;}
