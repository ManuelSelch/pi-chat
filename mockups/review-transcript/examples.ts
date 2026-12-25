export type ReviewFile = {
  path: string;
  comments: { location: string; body: string; excerpt: string }[];
};

export const examples: Record<"diff" | "file", ReviewFile[]> = {
  diff: [
    {
      path: "Sprechanlage/App/Domain/AppContainer.swift",
      comments: [
        { location: "New line 44", body: "Move this logic into the reducer. The view should just read state.isLight.", excerpt: "isLight: stream.state.isLight ?? stream.state.isActive," },
        { location: "Old line 47", body: "The UI should only trigger lightTapped.", excerpt: "if stream.state.isLight == nil {" },
      ],
    },
    {
      path: "Sprechanlage/Modules/Streaming/Sources/Domain/StreamFeature.swift",
      comments: [
        { location: "New line 34", body: "Don’t add a separate giraLightTapped action.", excerpt: "case giraLightTapped" },
      ],
    },
  ],
  file: [
    {
      path: "Sprechanlage/Modules/Streaming/Sources/Domain/StreamFeature.swift",
      comments: [
        { location: "Line 34", body: "Can we reuse lightTapped here instead of adding a second action?", excerpt: "case giraLightTapped" },
        { location: "Line 68", body: "Keep this guard. We shouldn’t dispatch anything if the stream is disconnected.", excerpt: "guard state.isConnected else { return .none }" },
      ],
    },
  ],
};
