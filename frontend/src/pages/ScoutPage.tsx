import { ChatPanel } from "../features/chat/ChatPanel";
import { PredictionsPanel } from "../features/predictions/PredictionsPanel";

/** The Predictions page: the ranked list with its player card, then the chat. */
export function ScoutPage() {
  return (
    <div className="flex flex-col gap-16 pt-1 pb-16 sm:pt-3">
      <PredictionsPanel />
      <ChatPanel />
    </div>
  );
}
