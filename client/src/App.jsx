import React, { useEffect, useState } from "react";
import { useReducer } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { io } from "socket.io-client";
import { reducer } from "./reducers/reducer";
import {
  BOARD_STYLES,
  initialChess960State,
  initialGameState,
  initialOldGameState,
  initialShatranj960State,
  initialSpecialGameState,
  initialCheckersGameState,
  status,
  initialNewVariantGameState,
  initialModernShatranjGameState,
  initialNewChess960State,
  initialFourPlayerGameState,
} from "./constants";
import { findUserAccountThunk, updateUserThunk } from "./store/usersSlice";
import actionTypes from "./reducers/actionTypes";
import Header from "./components/Header/Header";
import Homepage from "./pages/Homepage";
import ChessPage from "./pages/ChessPage";
import ShatranjPage from "./pages/ShatranjPage";
import NotFoundPage from "./pages/NotFoundPage";
import Footer from "./components/Footer/Footer";
import AppContext from "./contexts/Context";
import RegisterForm from "./components/forms/RegisterForm";
import LoginForm from "./components/forms/LoginForm";
import CreatePositionPage from "./pages/CreatePositionPage";
import ProfilePage from "./pages/ProfilePage";
import { getStoredColor } from "./utils/color";
import GamesListPage from "./pages/GamesListPage";
import {
  createPosition,
  createSpecialPosition,
  createOldPosition,
  createChess960Position,
  createShatranj960Position,
  createCheckersPosition,
  createNewVariantPosition,
  createModernShatranjPosition,
  createNewChess960Position,
} from "./helpers";
import {
  createFourPlayerPosition,
  migrateFourPlayerState,
  normalizeFourPlayerColor,
} from "./helpers/fourPlayer";
import SinglePlayerPage from "./pages/SinglePlayerPage";
import Chess960Page from "./pages/Chess960Page";
import Shatranj960Page from "./pages/Shatranj960Page";
import CheckersPage from "./pages/CheckersPage";
import NewVariantChessPage from "./pages/NewVariantChessPage";
import NewVariantChess960Page from "./pages/NewVariantChess960Page";
import AchievementsPage from "./pages/AchievementsPage";
import CollectionsPage from "./pages/CollectionsPage";
import ModernShatranjPage from "./pages/ModernShatranjPage";
import AnalysisPage from "./pages/AnalysisPage";
import PiecesInfo from "./components/PiecesInfo/PiecesInfo";
import PiecesPage from "./pages/PiecesPage";

function App() {
  const dispathUser = useDispatch();
  const savedBotState =
    typeof window !== "undefined" ? localStorage.getItem("botGameState") : null;
  const [start, setStart] = useState(Boolean(savedBotState));
  const savedVariant =
    typeof window !== "undefined"
      ? localStorage.getItem("chess_variant")
      : null;
  const savedMode =
    typeof window !== "undefined" ? localStorage.getItem("chess_mode") : null;
  const savedRulesVariant =
    typeof window !== "undefined"
      ? localStorage.getItem("chess_rules_variant")
      : null;
  const savedBoardSize =
    typeof window !== "undefined"
      ? parseInt(localStorage.getItem("boardSize") || "8", 10)
      : 8;
  const savedEditorState =
    typeof window !== "undefined"
      ? (() => {
          try {
            const value = JSON.parse(
              localStorage.getItem("editor_position_state") || "null",
            );
            return value?.position ? value : null;
          } catch {
            return null;
          }
        })()
      : null;
  let initialStateAtLoad =
    savedVariant === "custom" && savedRulesVariant === "four_player_chess"
      ? initialFourPlayerGameState
      : savedVariant === "shatranj"
      ? initialOldGameState
      : savedVariant === "special"
        ? initialSpecialGameState
        : savedVariant === "chess960"
          ? initialChess960State
          : savedVariant === "shatranj960"
            ? initialShatranj960State
            : savedVariant === "checkers_v2"
              ? initialCheckersGameState
              : savedVariant === "new_chess"
                ? initialNewVariantGameState
                : savedVariant === "new_chess960"
                  ? initialNewChess960State
                  : savedVariant === "four_player_chess"
                    ? initialFourPlayerGameState
                    : savedVariant === "shatranj_modern"
                      ? initialModernShatranjGameState
                      : initialGameState;

  if (savedMode === "editor") {
    initialStateAtLoad = {
      ...initialStateAtLoad,
      boardSize: savedEditorState?.boardSize || savedBoardSize,
      position: savedEditorState?.position || [
        createSpecialPosition(savedBoardSize),
      ],
      playerTurn: savedEditorState?.playerTurn || initialStateAtLoad.playerTurn,
      orientation:
        savedEditorState?.orientation || initialStateAtLoad.orientation,
      rulesVariant: savedEditorState?.rulesVariant || null,
    };
  } else {
    initialStateAtLoad = {
      ...initialStateAtLoad,
      boardSize:
        savedVariant === "four_player_chess" ||
        (savedVariant === "custom" &&
          savedRulesVariant === "four_player_chess")
          ? 14
          : savedVariant === "special" && savedEditorState?.boardSize
            ? savedEditorState.boardSize
            : 8,
      position:
        savedVariant === "custom" &&
        savedRulesVariant === "four_player_chess" &&
        savedEditorState?.position
          ? savedEditorState.position
          : savedVariant === "custom" &&
              savedRulesVariant === "four_player_chess"
            ? [createFourPlayerPosition()]
            : savedVariant === "special" && savedEditorState?.position
          ? savedEditorState.position
          : savedVariant === "shatranj"
            ? [createOldPosition(8)]
            : savedVariant === "special"
              ? [createSpecialPosition(8)]
              : savedVariant === "chess960"
                ? [createChess960Position(8)]
                : savedVariant === "shatranj960"
                  ? [createShatranj960Position(8)]
                  : savedVariant === "checkers_v2"
                    ? [createCheckersPosition(8)]
                    : savedVariant === "new_chess"
                      ? [createNewVariantPosition(8)]
                      : savedVariant === "new_chess960"
                        ? [createNewChess960Position(8)]
                        : savedVariant === "four_player_chess"
                          ? [createFourPlayerPosition()]
                          : savedVariant === "shatranj_modern"
                            ? [createModernShatranjPosition(8)]
                            : [createPosition(8)],
      playerTurn:
        savedVariant === "special" && savedEditorState?.playerTurn
          ? savedEditorState.playerTurn
          : initialStateAtLoad.playerTurn,
      orientation:
        savedVariant === "special" && savedEditorState?.orientation
          ? savedEditorState.orientation
          : initialStateAtLoad.orientation,
    };
  }

  if (savedBotState) {
    try {
      const parsedBotState = JSON.parse(savedBotState);
      const isActiveBotState =
        parsedBotState &&
        parsedBotState.isVsBot &&
        (parsedBotState.status === status.ongoing ||
          parsedBotState.status === status.promotion);

      if (isActiveBotState) {
        initialStateAtLoad =
          savedVariant === "four_player_chess"
            ? migrateFourPlayerState(parsedBotState)
            : parsedBotState;
        if (savedVariant === "four_player_chess") {
          localStorage.setItem(
            "chess_side",
            normalizeFourPlayerColor(localStorage.getItem("chess_side")),
          );
          localStorage.setItem(
            "botGameState",
            JSON.stringify(initialStateAtLoad),
          );
        }
      } else if (typeof window !== "undefined") {
        localStorage.removeItem("botGameState");
      }
    } catch {
      if (typeof window !== "undefined") {
        localStorage.removeItem("botGameState");
      }
    }
  }

  const [appState, dispatch] = useReducer(reducer, initialStateAtLoad);
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (savedVariant !== "four_player_chess" || typeof window === "undefined") return;
    const savedSide = localStorage.getItem("chess_side");
    if (savedSide) {
      localStorage.setItem("chess_side", normalizeFourPlayerColor(savedSide));
    }
  }, [savedVariant]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      localStorage.getItem("chess_mode") !== "editor"
    )
      return;

    localStorage.setItem(
      "editor_position_state",
      JSON.stringify({
        position: appState.position,
        boardSize: appState.boardSize,
        playerTurn: appState.playerTurn,
        orientation: appState.orientation,
        rulesVariant: appState.rulesVariant || null,
      }),
    );
  }, [appState]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const isActiveBotGame =
      appState?.isVsBot &&
      !appState?.isMultiplayer &&
      (appState.status === status.ongoing ||
        appState.status === status.promotion);

    if (isActiveBotGame) {
      localStorage.setItem("botGameState", JSON.stringify(appState));
      localStorage.setItem("chess_mode", "game");
    } else {
      localStorage.removeItem("botGameState");
    }
  }, [appState]);

  useEffect(() => {
    const serverUrl =
      "https://8f198ac9bccdb444-87-244-190-9.serveousercontent.com";
    const newSocket = io(serverUrl, {
      transports: ["websocket", "polling"],
      autoConnect: true,
    });
    setSocket(newSocket);

    return () => {
      if (newSocket) {
        newSocket.disconnect();
      }
    };
  }, []);

  const handlePlayChess = () => {
    setStart(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_variant", "chess");
      localStorage.removeItem("chess_mode");
      localStorage.removeItem("botGameState");
    }
    const newInitialState = {
      ...initialGameState,
      boardSize: 8,
      position: [createPosition(8)],
      isVsBot: true,
    };
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: { initialState: newInitialState },
    });
  };
  const handlePlayShatranj = () => {
    setStart(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_variant", "shatranj");
      localStorage.removeItem("chess_mode");
      localStorage.removeItem("botGameState");
    }
    const newInitialState = {
      ...initialOldGameState,
      boardSize: 8,
      position: [createOldPosition(8)],
      isVsBot: true,
    };
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: { initialState: newInitialState },
    });
  };
  const handlePlayChess960 = () => {
    setStart(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_variant", "chess960");
      localStorage.removeItem("chess_mode");
      localStorage.removeItem("botGameState");
    }
    const newInitialState = {
      ...initialChess960State,
      boardSize: 8,
      position: [createChess960Position(8)],
      isVsBot: true,
    };
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: { initialState: newInitialState },
    });
  };
  const handlePlayShatranj960 = () => {
    setStart(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_variant", "shatranj960");
      localStorage.removeItem("chess_mode");
      localStorage.removeItem("botGameState");
    }
    const newInitialState = {
      ...initialShatranj960State,
      boardSize: 8,
      position: [createShatranj960Position(8)],
      isVsBot: true,
    };
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: { initialState: newInitialState },
    });
  };
  const handlePlayCheckers = () => {
    setStart(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_variant", "checkers_v2");
      localStorage.removeItem("chess_mode");
      localStorage.removeItem("botGameState");
    }
    const newInitialState = {
      ...initialCheckersGameState,
      boardSize: 8,
      position: [createCheckersPosition(8)],
      isVsBot: true,
    };
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: { initialState: newInitialState },
    });
  };
  const handlePlayNewVariantChess = () => {
    setStart(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_variant", "new_chess");
      localStorage.removeItem("chess_mode");
      localStorage.removeItem("botGameState");
    }
    const newInitialState = {
      ...initialNewVariantGameState,
      boardSize: 8,
      position: [createNewVariantPosition(8)],
      isVsBot: true,
    };
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: { initialState: newInitialState },
    });
  };
  const handlePlayModernShatranj = () => {
    setStart(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_variant", "shatranj_modern");
      localStorage.removeItem("chess_mode");
      localStorage.removeItem("botGameState");
    }
    const newInitialState = {
      ...initialModernShatranjGameState,
      boardSize: 8,
      position: [createModernShatranjPosition(8)],
      isVsBot: true,
    };
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: { initialState: newInitialState },
    });
  };
  const handlePlayNewVariantChess960 = () => {
    setStart(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_variant", "new_chess960");
      localStorage.removeItem("chess_mode");
      localStorage.removeItem("botGameState");
    }
    const newInitialState = {
      ...initialNewChess960State,
      boardSize: 8,
      position: [createNewChess960Position(8)],
      isVsBot: true,
    };
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: { initialState: newInitialState },
    });
  };
  const handlePlayFourPlayer = () => {
    setStart(false);
    localStorage.setItem("chess_variant", "four_player_chess");
    localStorage.removeItem("chess_mode");
    localStorage.removeItem("botGameState");
    localStorage.setItem("chess_side", "yellow");
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: {
        initialState: {
          ...initialFourPlayerGameState,
          position: [createFourPlayerPosition()],
          boardSize: 14,
          isVsBot: true,
        },
      },
    });
  };
  const handlePlaySpecial = () => {
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_variant", "special");
      localStorage.setItem("chess_mode", "editor");
    }
    const currentBoardSize = appState.boardSize;
    const newInitialState = {
      ...initialSpecialGameState,
      boardSize: currentBoardSize,
      position: [createSpecialPosition(currentBoardSize)],
    };
    dispatch({
      type: actionTypes.RESET_GAME,
      payload: { initialState: newInitialState },
    });
  };
  const handlePlayMultiplayer = () => {
    setStart(false);
    if (typeof window !== "undefined") {
      localStorage.setItem("chess_mode", "multiplayer");
      localStorage.removeItem("botGameState");
    }
  };
  const providerState = {
    appState,
    dispatch,
    socket,
  };
  const user = useSelector((state) => state.users.user);
  useEffect(() => {
    dispathUser(findUserAccountThunk());
  }, [dispathUser]);
  useEffect(() => {
    if (!socket) return;

    const onRatingUpdated = ({ myRating, opponentRating }) => {
      if (user?._id) {
        dispathUser(
          updateUserThunk({
            id: user._id,
            values: { rating: myRating },
          }),
        );
      }

      dispatch({
        type: actionTypes.UPDATE_OPPONENT_RATING,
        payload: opponentRating,
      });
    };

    socket.on("ratingUpdated", onRatingUpdated);
    return () => {
      socket.off("ratingUpdated", onRatingUpdated);
    };
  }, [socket, user, dispathUser]);
  useEffect(() => {
    if (typeof window === "undefined") return;

    const DEFAULT_LIGHT_COLOR = "#e3ebe0";
    const DEFAULT_DARK_COLOR = "#628066";

    const savedStyle = localStorage.getItem("boardStyle");

    if (savedStyle === "custom") {
      if (user) {
        const light = user.boardColor?.light || DEFAULT_LIGHT_COLOR;
        const dark = user.boardColor?.dark || DEFAULT_DARK_COLOR;

        document.documentElement.style.setProperty(
          "--light-square-color",
          light,
        );
        document.documentElement.style.setProperty("--dark-square-color", dark);
      }
      return;
    }

    if (savedStyle && BOARD_STYLES[savedStyle]) {
      const selected = BOARD_STYLES[savedStyle];
      document.documentElement.style.setProperty(
        "--light-square-color",
        selected.light,
      );
      document.documentElement.style.setProperty(
        "--dark-square-color",
        selected.dark,
      );
      return;
    }

    const savedUserPieceStyle =
      user?.achievements?.selectedPieceSet ||
      localStorage.getItem("pieceStyle");

    if (savedUserPieceStyle === "iridium" && user?.role !== "admin") {
      localStorage.setItem("pieceStyle", "standart");
    } else if (savedUserPieceStyle) {
      localStorage.setItem("pieceStyle", savedUserPieceStyle);
    }

    try {
      const light = getStoredColor("lightSquareColor", DEFAULT_LIGHT_COLOR);
      const dark = getStoredColor("darkSquareColor", DEFAULT_DARK_COLOR);

      document.documentElement.style.setProperty("--light-square-color", light);
      document.documentElement.style.setProperty("--dark-square-color", dark);
    } catch {
      document.documentElement.style.setProperty(
        "--light-square-color",
        DEFAULT_LIGHT_COLOR,
      );
      document.documentElement.style.setProperty(
        "--dark-square-color",
        DEFAULT_DARK_COLOR,
      );
    }
  }, [user]);
  return (
    <AppContext.Provider value={providerState}>
      <BrowserRouter>
        <Header
          onPlaySpecial={handlePlaySpecial}
          onPlayMultiplayer={handlePlayMultiplayer}
          start={start}
          setStart={setStart}
        />
        <Routes>
          <Route path="/" element={<Homepage />} />
          <Route path="/register" element={<RegisterForm />} />
          <Route path="/login" element={<LoginForm />} />
          <Route path="/account" element={<ProfilePage />} />
          <Route path="/profile/:userId" element={<ProfilePage />} />
          <Route
            path="/play"
            element={
              <SinglePlayerPage
                onPlayChess={handlePlayChess}
                onPlayShatranj={handlePlayShatranj}
                onPlayChess960={handlePlayChess960}
                onPlayShatranj960={handlePlayShatranj960}
                onPlayCheckers={handlePlayCheckers}
                onPlayNewVariantChess={handlePlayNewVariantChess}
                onPlayModernShatranj={handlePlayModernShatranj}
                onPlayNewVariantChess960={handlePlayNewVariantChess960}
                onPlayFourPlayer={handlePlayFourPlayer}
              />
            }
          />
          {user && (
            <Route
              path="/games"
              element={<GamesListPage start={start} setStart={setStart} />}
            />
          )}
          <Route
            path="/play-chess"
            element={<ChessPage start={start} setStart={setStart} />}
          />
          <Route
            path="/play-shatranj"
            element={<ShatranjPage start={start} setStart={setStart} />}
          />
          <Route
            path="/play-chess960"
            element={<Chess960Page start={start} setStart={setStart} />}
          />
          <Route
            path="/play-shatranj960"
            element={<Shatranj960Page start={start} setStart={setStart} />}
          />
          <Route
            path="/play-checkers"
            element={<CheckersPage start={start} setStart={setStart} />}
          />
          <Route
            path="/play-new-variant-chess"
            element={<NewVariantChessPage start={start} setStart={setStart} />}
          />
          <Route
            path="/play-shatranj-modern"
            element={<ModernShatranjPage start={start} setStart={setStart} />}
          />
          <Route
            path="/play-new-variant-chess960"
            element={
              <NewVariantChess960Page start={start} setStart={setStart} />
            }
          />
          <Route
            path="/play-four-player"
            element={<ChessPage start={start} setStart={setStart} />}
          />
          {user && (
            <Route path="/create-position" element={<CreatePositionPage />} />
          )}
          {user && (
            <Route path="/achievements" element={<AchievementsPage />} />
          )}
          {user && (
            <Route path="/analysis" element={<AnalysisPage />} />
          )}
          {user && (
            <Route path="/pieces-info" element={<PiecesPage />} />
          )}
          {user && <Route path="/collections" element={<CollectionsPage />} />}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <Footer />
      </BrowserRouter>
    </AppContext.Provider>
  );
}

export default App;
