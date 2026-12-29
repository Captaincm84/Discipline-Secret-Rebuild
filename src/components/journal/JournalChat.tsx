import {useDemo} from "@/lib/demo";
import { useState, type FormEvent } from "react";
import { MessageCircle, Send } from "lucide-react";
import { useJournalReport } from "@/lib/journal-report";
import { answerJournalQuestion } from "@/lib/journal-chat";

type Message = { role: "user" | "assistant"; text: string };
type Topic = ReturnType<typeof answerJournalQuestion>["topic"];

export function JournalChat() {
  const {demo}=useDemo();
  const report=useJournalReport();
  const [draft,setDraft]=useState("");
  const [messages,setMessages]=useState<Message[]>([]);
  const [topic,setTopic]=useState<Topic>();
  const ask=(question:string)=>{
    const text=question.trim().slice(0,300);
    if (!text) return;
    const answer=answerJournalQuestion(text,demo?report.entries.map(e=>({...e,isSample:false})):report.entries,report.source,report.currency||"USD",topic);
    const exchange:Message[]=[{role:"user",text},{role:"assistant",text:answer.text}];
    setMessages(current=>[...current,...exchange].slice(-24));
    setTopic(answer.topic); setDraft("");
  };
  const submit=(event:FormEvent)=>{event.preventDefault();ask(draft);};
  return <section data-demo-interactive aria-labelledby="journal-chat-title" className="mt-5 space-y-3 rounded-lg border border-border bg-background p-4">
    <div><h3 id="journal-chat-title" className="flex items-center gap-2 font-semibold"><MessageCircle className="size-4 text-info"/>Journal Chat</h3>
      <p className="mt-1 text-xs text-muted-foreground">Ask about your journal results, mistakes, good points, strategy focus, discipline or ways to improve. Replies use the selected journal’s recorded closed trades and notes.</p></div>
    {messages.length===0 && <div className="flex flex-wrap gap-2">
      {["Which session is most profitable?","Compare quantities","Which hour performs best?","Which strategy is most profitable?"].map(q=>
        <button key={q} type="button" onClick={()=>ask(q)} className="rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-surface-alt">{q}</button>)}
    </div>}
    {messages.length>0 && <div role="log" aria-live="polite" className="max-h-80 space-y-2 overflow-y-auto">
      {messages.map((message,i)=><p key={i} className={message.role==="user"?"ml-auto max-w-[90%] rounded-lg bg-primary/15 p-2 text-sm":"mr-auto max-w-[95%] rounded-lg border border-border bg-card p-2 text-sm"}>
        <span className="sr-only">{message.role==="user"?"You: ":"Journal: "}</span>{message.text}</p>)}
    </div>}
    <form onSubmit={submit} className="flex items-center gap-2">
      <input aria-label="Ask about journal" value={draft} maxLength={300} onChange={e=>setDraft(e.target.value)}
        placeholder="Ask about your journal…" className="min-w-0 flex-1 rounded-md border border-border bg-card px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-info"/>
      <button type="submit" disabled={!draft.trim()} aria-label="Send question" className="rounded-md bg-primary p-2 text-primary-foreground disabled:opacity-50"><Send className="size-4"/></button>
    </form>
    {messages.length>0 && <button type="button" onClick={()=>{setMessages([]);setTopic(undefined);}} className="text-xs text-muted-foreground underline">Clear conversation</button>}
  </section>;
}
