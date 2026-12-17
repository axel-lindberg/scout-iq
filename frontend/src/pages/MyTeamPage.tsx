import { ChatLauncher } from "../features/chat/ChatLauncher";
import { MyTeamPanel } from "../features/team/MyTeamPanel";

const TEAM_QUESTIONS = ["Who should I sell this week?", "Who should I captain from my team?", "Is a -4 hit worth it?"];

/** Load or pick a squad and get feedback on it; the chat (from the corner) knows the team. */
export function MyTeamPage() {
  return (
    <div className="pb-24">
      <MyTeamPanel />
      <ChatLauncher suggestions={TEAM_QUESTIONS} />
    </div>
  );
}
