import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppContext } from "../../contexts/Context";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
  BOARD_STYLES,
  initialCheckersGameState,
  initialChess960State,
  initialGameState,
  initialNewChess960State,
  initialNewVariantGameState,
  initialModernShatranjGameState,
  initialOldGameState,
  initialShatranj960State,
  initialFourPlayerGameState,
  status as statusMap,
} from "../../constants";
import actionTypes from "../../reducers/actionTypes";
import { updateUserThunk } from "../../store/usersSlice";
import { setSoundEnabled, isSoundEnabled } from "../../helpers/playMoveSound";
import { imageMap } from '../../utils/chessIcons';
import styles from "./GameInfoPanel.module.scss";
import Timer from "../Timer/Timer";
import {
  getConfiguredPlayerColors,
  isFourPlayerGame,
} from "../../helpers/fourPlayer";

const GameInfoPanel = (props) => {
  const { status, start, setStart } = props;
  const { dispatch, appState, socket } = useAppContext();
  const [botLevel, setBotLevel] = useState(
    parseInt(localStorage.getItem("bot_level") || "1", 10),
  );
  const [soundEnabled, setSoundEnabledState] = useState(isSoundEnabled());
  const reduxDispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.users.user);
  const { t } = useTranslation();
  const [boardStyle, setBoardStyle] = useState(
    localStorage.getItem("boardStyle") || "standart",
  );
  const [pieceStyle, setPieceStyle] = useState(
    localStorage.getItem("pieceStyle") || "standart",
  );
  const [selectedColor, setSelectedColor] = useState(null);

  useEffect(() => {
    if (!user) {
      const savedStyle = localStorage.getItem("pieceStyle") || "standart";
      setPieceStyle(savedStyle);
      return;
    }

    const savedUserStyle = user?.achievements?.selectedPieceSet || "standart";
    const normalizedStyle =
      savedUserStyle === "iridium" && user?.role !== "admin"
        ? "standart"
        : savedUserStyle;

    setPieceStyle(normalizedStyle);
    localStorage.setItem("pieceStyle", normalizedStyle);
  }, [user]);

  const getEarlyExitLossUpdate = () => {
    if (!user?._id) return null;
    const mode =
      typeof window !== "undefined"
        ? localStorage.getItem("chess_variant")
        : null;
    const chessMode =
      typeof window !== "undefined" ? localStorage.getItem("chess_mode") : null;
    if (
      (mode === "special" && chessMode === "editor") ||
      (mode === "custom" && chessMode === "multiplayer")
    )
      return null;
    else if (
      appState.status !== statusMap.ongoing &&
      appState.status !== statusMap.promotion
    ) {
      return null;
    }

    const updateValues = {
      loses: (user.loses || 0) + 1,
    };
    if (appState.isVsBot) {
      updateValues.botLoses = (user.botLoses || 0) + 1;
    }
    if (appState.isMultiplayer) {
      updateValues.multiLoses = (user.multiLoses || 0) + 1;
    }
    return updateValues;
  };
  const onClickWhite = () => {
    localStorage.setItem("chess_side", "white");
    dispatch({ type: actionTypes.SET_ORIENTATION, payload: "white" });
  };
  const onClickBlack = () => {
    localStorage.setItem("chess_side", "black");
    dispatch({ type: actionTypes.SET_ORIENTATION, payload: "black" });
  };
  const onSelectFourPlayerColor = (color) => {
    setSelectedColor(color);
    localStorage.setItem("chess_side", color);
    dispatch({ type: actionTypes.SET_ORIENTATION, payload: color });
  };
  const onClickStart = () => {
    localStorage.setItem("chess_mode", "game");
    setStart(true);
    dispatch({ type: actionTypes.START_TIMER });
  };
  const onClickExit = () => {
    const isActiveGame =
      appState.status === statusMap.ongoing ||
      appState.status === statusMap.promotion;

    if (
      appState.isMultiplayer &&
      isActiveGame &&
      !isFourPlayerGame()
    ) {
      const playerSide =
        localStorage.getItem("chess_side") || appState.orientation;
      const winnerSide = playerSide === "white" ? "black" : "white";

      if (socket && appState.roomId) {
        socket.emit("leaveGame", { roomId: appState.roomId });
        localStorage.removeItem("roomId");
      }

      dispatch({
        type: actionTypes.SET_STATUS,
        payload: statusMap[winnerSide],
      });
      return;
    }

    const updateValues = getEarlyExitLossUpdate();
    if (updateValues) {
      reduxDispatch(updateUserThunk({ id: user._id, values: updateValues }));
    }

    if (appState?.isMultiplayer && socket && appState?.roomId) {
      if (socket && appState?.roomId) {
        socket.emit("leaveGame", {
          roomId: appState.roomId,
        });
      }
      dispatch({
        type: actionTypes.SET_MULTIPLAYER,
        payload: {
          isMultiplayer: false,
          roomId: null,
          whiteTime: null,
          blackTime: null,
        },
      });
      localStorage.removeItem("roomId");
    }
    localStorage.setItem("chess_mode", "multiplayer");
    localStorage.removeItem("botGameState");
    setStart(false);
    if (
      !isFourPlayerGame() &&
      (appState?.isMultiplayer ||
        window.localStorage.getItem("chess_mode") === "multiplayer")
    ) {
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: { initialState: initialGameState },
      });
    }
  };
  const onClickStartNew = () => {
    const isActiveGame =
      appState.status === statusMap.ongoing ||
      appState.status === statusMap.promotion;

    if (appState.isVsBot && isActiveGame) {
      const playerSide =
        localStorage.getItem("chess_side") || appState.orientation;
      const winnerSide = playerSide === "white" ? "black" : "white";

      dispatch({
        type: actionTypes.SET_STATUS,
        payload: statusMap[winnerSide],
      });
      return;
    }

    const updateValues = getEarlyExitLossUpdate();
    if (updateValues) {
      reduxDispatch(updateUserThunk({ id: user._id, values: updateValues }));
    }

    if (appState?.isMultiplayer && socket && appState?.roomId) {
      dispatch({
        type: actionTypes.SET_MULTIPLAYER,
        payload: {
          isMultiplayer: false,
          roomId: null,
          whiteTime: null,
          blackTime: null,
        },
      });
      socket.emit("leaveGame", { roomId: appState.roomId });
      localStorage.removeItem("roomId");
    }

    localStorage.setItem("chess_mode", "game");
    localStorage.removeItem("botGameState");
    setStart(false);
    setSelectedColor(null);
    if (window.localStorage.getItem("chess_variant") === "chess") {
      window.localStorage.setItem("chess_variant", "chess");
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialGameState,
            isVsBot: appState.isVsBot,
            opponent: appState.opponent,
          },
        },
      });
    }
    if (window.localStorage.getItem("chess_variant") === "shatranj") {
      window.localStorage.setItem("chess_variant", "shatranj");
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialOldGameState,
            isVsBot: appState.isVsBot,
            opponent: appState.opponent,
          },
        },
      });
    }
    if (window.localStorage.getItem("chess_variant") === "chess960") {
      window.localStorage.setItem("chess_variant", "chess960");
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialChess960State,
            isVsBot: appState.isVsBot,
            opponent: appState.opponent,
          },
        },
      });
    }
    if (window.localStorage.getItem("chess_variant") === "shatranj960") {
      window.localStorage.setItem("chess_variant", "shatranj960");
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialShatranj960State,
            isVsBot: appState.isVsBot,
          },
        },
      });
    }
    if (window.localStorage.getItem("chess_variant") === "checkers_v2") {
      window.localStorage.setItem("chess_variant", "checkers_v2");
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialCheckersGameState,
            isVsBot: appState.isVsBot,
          },
        },
      });
    }
    if (window.localStorage.getItem("chess_variant") === "new_chess") {
      window.localStorage.setItem("chess_variant", "new_chess");
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialNewVariantGameState,
            isVsBot: appState.isVsBot,
          },
        },
      });
    }
    if (window.localStorage.getItem("chess_variant") === "shatranj_modern") {
      window.localStorage.setItem("chess_variant", "shatranj_modern");
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialModernShatranjGameState,
            isVsBot: appState.isVsBot,
          },
        },
      });
    }
    if (window.localStorage.getItem("chess_variant") === "new_chess960") {
      window.localStorage.setItem("chess_variant", "new_chess960");
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialNewChess960State,
            isVsBot: appState.isVsBot,
          },
        },
      });
    }
    if (isFourPlayerGame()) {
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialFourPlayerGameState,
            isVsBot: appState.isVsBot,
          },
        },
      });
    }
    if (
      !isFourPlayerGame() &&
      (appState?.isMultiplayer ||
        window.localStorage.getItem("chess_mode") === "multiplayer")
    ) {
      dispatch({
        type: actionTypes.RESET_GAME,
        payload: {
          initialState: {
            ...initialGameState,
            isVsBot: appState.isVsBot,
            opponent: appState.opponent,
          },
        },
      });
    }
  };
  const handleToggle = () => {
    if (isFourPlayerGame()) {
      const playerColors = getConfiguredPlayerColors();
      const currentIndex = playerColors.indexOf(appState.orientation);
      const nextOrientation =
        playerColors[
          (currentIndex + 1 + playerColors.length) %
            playerColors.length
        ];
      dispatch({ type: actionTypes.SET_ORIENTATION, payload: nextOrientation });
      return;
    }
    dispatch({ type: actionTypes.TOGGLE_ORIENTATION });
  };
  const gameStatusMessage = () => {
    if (status === statusMap.draw) {
      return t("game_info_panel.draw");
    }
    if (status.endsWith(" wins")) {
      const winnerColor = status.replace(" wins", "").toLowerCase();
      return `${t(`captured_pieces.${winnerColor}`)} ${t("game_info_panel.wins")}`;
    }
    if (status !== statusMap.ongoing && status !== statusMap.promotion) {
      return t("game_info_panel.game_over");
    }
    return `${t("game_info_panel.turn")} ${t(`captured_pieces.${appState?.playerTurn}`)}`;
  };
  const handlePieceStyleChange = (event) => {
    const style = event.target.value;
    const isAdmin = user?.role === "admin";

    if (style === "iridium" && !isAdmin) {
      return;
    }

    if (
      style !== "standart" &&
      style !== "iridium" &&
      !user?.achievements?.pieceSets?.[style]
    ) {
      return;
    }

    setPieceStyle(style);
    localStorage.setItem("pieceStyle", style);

    if (user?._id) {
      reduxDispatch(
        updateUserThunk({
          id: user._id,
          values: {
            achievements: {
              ...user.achievements,
              selectedPieceSet: style,
            },
          },
        }),
      );
    }
  };
  const handleBoardStyleChange = (event) => {
    const styleBoard = event.target.value;
    setBoardStyle(styleBoard);

    const selected = BOARD_STYLES[styleBoard];

    if (selected) {
      document.documentElement.style.setProperty(
        "--light-square-color",
        selected.light,
      );
      document.documentElement.style.setProperty(
        "--dark-square-color",
        selected.dark,
      );

      localStorage.setItem("boardStyle", styleBoard);
    }
  };
  const handleBotLevelChange = (event) => {
    const level = parseInt(event.target.value, 10);
    setBotLevel(level);
    localStorage.setItem("bot_level", level.toString());
  };
  const unlockedSets = user?.achievements?.pieceSets || {};
  const isAdmin = user?.role === "admin";
  const isFourPlayer = isFourPlayerGame();
  const isActiveGame =
    status === statusMap.ongoing || status === statusMap.promotion;

  const pieceOptions = [
    { value: "standart", label: t("style_panel.standart"), unlocked: true },
    ...(isAdmin
      ? [{ value: "iridium", label: t("style_panel.iridium"), unlocked: true }]
      : []),
    {
      value: "bronze",
      label: t("style_panel.bronze"),
      unlocked: unlockedSets.bronze,
    },
    {
      value: "silver",
      label: t("style_panel.silver"),
      unlocked: unlockedSets.silver,
    },
    {
      value: "gold",
      label: t("style_panel.gold"),
      unlocked: unlockedSets.gold,
    },
    {
      value: "platinum",
      label: t("style_panel.platinum"),
      unlocked: unlockedSets.platinum,
    },
  ];
  return (
    <div className={styles.wrapper}>
      {!start &&
        !appState?.isMultiplayer &&
        window.localStorage.getItem("chess_mode") !== "multiplayer" && (
          <div className={styles["start-panel"]}>
            <h1>{t("game_info_panel.choose_color")}</h1>
            {isFourPlayer ? (
              <div className={styles["img-div"]}>
                <img
                  src={imageMap.yellow_king}
                  alt="yellow"
                  className={`${styles["img-style"]} ${selectedColor === "yellow" ? styles["active"] : ""}`}
                  onClick={() => onSelectFourPlayerColor("yellow")}
                />
                <img
                  src={imageMap.blue_king}
                  alt="blue"
                  className={`${styles["img-style"]} ${selectedColor === "blue" ? styles["active"] : ""}`}
                  onClick={() => onSelectFourPlayerColor("blue")}
                />
                <img
                  src={imageMap.green_king}
                  alt="green"
                  className={`${styles["img-style"]} ${selectedColor === "green" ? styles["active"] : ""}`}
                  onClick={() => onSelectFourPlayerColor("green")}
                />
                <img
                  src={imageMap.red_king}
                  alt="red"
                  className={`${styles["img-style"]} ${selectedColor === "red" ? styles["active"] : ""}`}
                  onClick={() => onSelectFourPlayerColor("red")}
                />
              </div>
            ) : (
              <div className={styles["img-div"]}>
                <img
                  src={imageMap.black_king}
                  alt="black"
                  className={`${styles["img-style"]} ${selectedColor === "black" ? styles["active"] : ""}`}
                  onClick={() => {
                    setSelectedColor("black");
                    onClickBlack();
                  }}
                />
                <img
                  src={imageMap.white_king}
                  alt="white"
                  className={`${styles["img-style"]} ${selectedColor === "white" ? styles["active"] : ""}`}
                  onClick={() => {
                    setSelectedColor("white");
                    onClickWhite();
                  }}
                />
              </div>
            )}
            <div className={styles["bot-level-div"]}>
              <p>{t("game_info_panel.bot_level")}</p>
              <select value={botLevel} onChange={handleBotLevelChange}>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
              </select>
            </div>
            <div className={styles['bot-start']}>
              <button onClick={onClickStart} disabled={!selectedColor}>
                {t("game_info_panel.start")}
              </button>
            </div>
          </div>
        )}
      {localStorage.getItem("chess_variant") !== "special" && start && (
        <div className={styles["game-status"]}>
          <div className={styles["game-message"]}>
            <div className={styles["game-message-text"]}>
              <h2>{gameStatusMessage()}</h2>
            </div>
            <Timer />
            <div className={styles["buttons-div"]}>
              <h3>{t("style_panel.board_style")}</h3>
              <select value={boardStyle} onChange={handleBoardStyleChange}>
                <option value="standart">{t("style_panel.standart")}</option>
                <option value="classic">{t("style_panel.classic")}</option>
                <option value="shatranj">{t("header.shatranj")}</option>
                <option value="violet">{t("style_panel.violet")}</option>
                <option value="blue">{t("style_panel.blue")}</option>
                <option value="white">{t("style_panel.white")}</option>
                <option value="green">{t("style_panel.green")}</option>
                <option value="pale">{t("style_panel.pale")}</option>
                <option value="yellow">{t("style_panel.yellow")}</option>
                <option value="orange">{t("style_panel.orange")}</option>
                <option value="red">{t("style_panel.red")}</option>
                <option value="alexandrite">
                  {t("style_panel.alexandrite")}
                </option>
                <option value="onix">{t("style_panel.onix")}</option>
              </select>
              <h3>{t("style_panel.piece_style")}</h3>
              <select
                value={pieceStyle}
                onChange={handlePieceStyleChange}
                disabled={localStorage.getItem("chess_variant") === "custom"}
              >
                {pieceOptions.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                    disabled={!option.unlocked}
                  >
                    {option.label}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  const newValue = !soundEnabled;

                  setSoundEnabledState(newValue);
                  setSoundEnabled(newValue);
                }}
              >
                {soundEnabled
                  ? `${t("custom_panel.sounds_on")}`
                  : `${t("custom_panel.sounds_off")}`}
              </button>
              <button onClick={handleToggle}>
                {t("custom_panel.rotate_board")}
              </button>
              {!appState?.isMultiplayer ? (
                <button onClick={onClickStartNew}>
                  {appState?.isVsBot && isActiveGame
                    ? t("game_info_panel.surrender")
                    : t("game_info_panel.start_again")}
                </button>
              ) : (
                <button onClick={onClickExit}>
                  {isActiveGame && !isFourPlayer
                    ? t("game_info_panel.surrender")
                    : t("game_info_panel.exit")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GameInfoPanel;
