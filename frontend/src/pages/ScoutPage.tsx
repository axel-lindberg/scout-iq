import { ChatLauncher } from "../features/chat/ChatLauncher";
import { PredictionsPanel } from "../features/predictions/PredictionsPanel";

/** The Predictions page: the ranked list with its player card; the chat opens from the corner. */
export function ScoutPage() {
  return (
    <div className="pt-1 pb-24 sm:pt-3">
      <PredictionsPanel />
      <ChatLauncher />
    </div>
  );
}
