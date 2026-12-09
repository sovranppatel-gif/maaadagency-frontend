"use client";
import { use } from "react";
import { FeedbackDetail } from "@/components/feedback/FeedbackDetail";
export default function FeedbackDetailPage({params}:{params:Promise<{id:string}>}){const {id}=use(params);return <FeedbackDetail id={id} admin/>;}
