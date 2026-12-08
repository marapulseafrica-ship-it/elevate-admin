import { redirect } from "next/navigation";

// Old leads screen — everything now lives in My Restaurants / Pipeline
export default function OldLeadsPage() {
  redirect("/agent/pipeline");
}
