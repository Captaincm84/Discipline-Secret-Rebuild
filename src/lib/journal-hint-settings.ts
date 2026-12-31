import {useAccountWorkspace} from "./account-workspace";
import {useJournalReport} from "./journal-report";
import {normalizeHintRules,type HintProfile} from "./hint-rules";
export function useJournalHintSettings(){const workspace=useAccountWorkspace(),report=useJournalReport();const scope=report.source==="mt5"?"mt5:"+(report.mt5Account?.id||"pending"):"manual";const profile:HintProfile=workspace.data.hintProfiles?.[scope]||{mode:"Intraday",profiles:{}};return {profile,rules:normalizeHintRules(profile.profiles[profile.mode]),scope,ready:report.source!=="mt5"||!!report.mt5Account,save:(next:HintProfile)=>workspace.update({hintProfiles:{...workspace.data.hintProfiles,[scope]:next}})};}
