import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { useAppContext } from "../../contexts/Context";
import Pieces from "../Pieces/Pieces";
import Promotion from "../Promotion/Promotion";
import accountIcon from "../../assets/icons/other/account.png";
import computerIcon from "../../assets/icons/other/computer.png";
import styles from "./ChessBoard.module.scss";
import { useTranslation } from "react-i18next";
import {
  getConfiguredPlayerColors,
  getFourPlayerDisplaySquare,
  getFourPlayerRealSquare,
  isFourPlayerGame,
} from "../../helpers/fourPlayer";
import { getArrowGeometry } from "../../helpers/getArrowGeometry";
import { IMAGE_SRC } from "../../constants";

const ChessBoard = (props) => {
  const { status } = props;
  const { t } = useTranslation();
  const { appState } = useAppContext();
  const navigate = useNavigate();
  const user = useSelector((state) => state.users.user);
  const boardSize = appState.boardSize;
  const [window, setWindow] = useState(false);
  const orientation = appState.orientation;
  const isFourPlayer = isFourPlayerGame();

  const [arrows, setArrows] = useState([]);
  const [startSquare, setStartSquare] = useState(null);

  const [highlightedSquares, setHighlightedSquares] = useState([]);

  const arrowColor =
    user?.arrowColor || localStorage.getItem("arrowColor") || "#ffaa00";
  const squareColor =
    user?.squareColor || localStorage.getItem("squareColor") || "#0011ff7f";
  useEffect(() => {
    if (status !== "Ongoing" && status !== "Promotion") {
      const timer = setTimeout(() => {
        setWindow(true);
      }, 3000);
      return () => clearTimeout(timer);
    } else {
      setWindow(false);
    }
  }, [status]);

  const getSquareFromCoords = (clientX, clientY, boardElement) => {
    const rect = boardElement.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    let colIdx = Math.floor((x / rect.width) * boardSize);
    let rowIdx = Math.floor((y / rect.height) * boardSize);

    colIdx = Math.max(0, Math.min(boardSize - 1, colIdx));
    rowIdx = Math.max(0, Math.min(boardSize - 1, rowIdx));

    if (isFourPlayer) {
      [rowIdx, colIdx] = getFourPlayerRealSquare(
        rowIdx,
        colIdx,
        orientation,
        boardSize,
      );
    } else if (orientation === "black") {
      colIdx = boardSize - 1 - colIdx;
      rowIdx = boardSize - 1 - rowIdx;
    }

    return `${colIdx},${rowIdx}`;
  };
  const getSquareCenter = (square) => {
    if (!square) return { x: 0, y: 0 };

    let [colIdx, rowIdx] = square.split(",").map(Number);

    if (isFourPlayer) {
      [rowIdx, colIdx] = getFourPlayerDisplaySquare(
        rowIdx,
        colIdx,
        orientation,
        boardSize,
      );
    } else if (orientation === "black") {
      colIdx = boardSize - 1 - colIdx;
      rowIdx = boardSize - 1 - rowIdx;
    }

    const cellSize = 100 / boardSize;
    const x = colIdx * cellSize + cellSize / 2;
    const y = rowIdx * cellSize + cellSize / 2;

    return { x: `${x}%`, y: `${y}%` };
  };

  const handleMouseDown = (e) => {
    if (e.button === 2) {
      e.preventDefault();
      const boardElement = e.currentTarget;
      const square = getSquareFromCoords(e.clientX, e.clientY, boardElement);
      setStartSquare(square);
    } else if (e.button === 0) {
      setArrows([]);
      setHighlightedSquares([]);
    }
  };

  const handleMouseUp = (e) => {
    if (e.button === 2 && startSquare) {
      e.preventDefault();
      const boardElement = e.currentTarget;
      const endSquare = getSquareFromCoords(e.clientX, e.clientY, boardElement);

      if (startSquare !== endSquare) {
        const newArrow = { start: startSquare, end: endSquare };
        setArrows((prev) => {
          const exists = prev.some(
            (a) => a.start === newArrow.start && a.end === newArrow.end,
          );
          if (exists)
            return prev.filter(
              (a) => !(a.start === newArrow.start && a.end === newArrow.end),
            );
          return [...prev, newArrow];
        });
      } else {
        setHighlightedSquares((prev) => {
          if (prev.includes(endSquare)) {
            return prev.filter((sq) => sq !== endSquare);
          }
          return [...prev, endSquare];
        });
      }
      setStartSquare(null);
    }
  };

  const onClickStartNew = () => {
    setWindow(false);
  };
  const gameStatusMessage = () => {
    if (status === "Draw") return t("game_info_panel.draw");
    if (status.endsWith(" wins")) {
      const winner = status.replace(" wins", "").toLowerCase();
      return `${t(`captured_pieces.${winner}`)} ${t("game_info_panel.wins")}`;
    }
    if (
      (status === "Draw" &&
        localStorage.getItem("chess_variant") === "shatranj") ||
      localStorage.getItem("chess_variant") === "shatranj960"
    ) {
      return appState?.playerTurn === "white"
        ? t("game_info_panel.black_wins")
        : t("game_info_panel.white_wins");
    }
  };

  const userSide =
    typeof window !== "undefined"
      ? localStorage.getItem("chess_side") || orientation
      : orientation;

  const formatPlayerName = ({
    currentUser,
    opponent,
    fallback,
    isCurrentSide,
  }) => {
    if (isCurrentSide && currentUser?.name) {
      const ratingPart = currentUser?.rating ? ` ${currentUser.rating}` : "";
      return `${currentUser.name}${ratingPart}`;
    }

    if (opponent?.name) {
      const ratingPart = opponent?.rating ? ` ${opponent.rating}` : "";
      return `${opponent.name}${ratingPart}`;
    }

    return fallback;
  };

  let whitePlayer = appState.isMultiplayer
    ? {
        color: "White",
        name: formatPlayerName({
          currentUser: user,
          opponent: appState.opponent,
          fallback: "White player",
          isCurrentSide: userSide === "white",
        }),
        achievement:
          userSide === "white"
            ? user?.achievements.selectedIcon
            : appState.opponent?.selectedAchievement,
        achievementLevel:
          userSide === "white" ? null : appState.opponent?.achievementLevel,
        avatar:
          userSide === "white"
            ? user?.avatar || accountIcon
            : appState.opponent?.avatar || accountIcon,
        isOpponent: userSide !== "white",
      }
    : {
        color: "White",
        name: formatPlayerName({
          currentUser: user,
          opponent: appState.opponent,
          fallback: "White player",
          isCurrentSide: userSide === "white",
        }),
        achievement:
          userSide === "white"
            ? user?.achievements.selectedIcon
            : appState.opponent?.selectedAchievement,
        achievementLevel:
          userSide === "white" ? null : appState.opponent?.achievementLevel,
        avatar:
          userSide === "white" && user
            ? user?.avatar || accountIcon
            : accountIcon,
      };

  let blackPlayer = appState.isMultiplayer
    ? {
        color: "Black",
        name: formatPlayerName({
          currentUser: user,
          opponent: appState.opponent,
          fallback: "Black player",
          isCurrentSide: userSide === "black",
        }),
        achievement:
          userSide === "black"
            ? user?.achievements.selectedIcon
            : appState.opponent?.selectedAchievement,
        achievementLevel:
          userSide === "black" ? null : appState.opponent?.achievementLevel,
        avatar:
          userSide === "black"
            ? user?.avatar || accountIcon
            : appState.opponent?.avatar || accountIcon,
        isOpponent: userSide !== "black",
      }
    : {
        color: "Black",
        name: formatPlayerName({
          currentUser: user,
          opponent: appState.opponent,
          fallback: "Black player",
          isCurrentSide: userSide === "black",
        }),
        achievement:
          userSide === "black"
            ? user?.achievements.selectedIcon
            : appState.opponent?.selectedAchievement,
        achievementLevel:
          userSide === "black" ? null : appState.opponent?.achievementLevel,
        avatar:
          userSide === "black" && user
            ? user?.avatar || accountIcon
            : accountIcon,
      };

  const isVsBot = !!appState.isVsBot;
  const botSide = userSide === "white" ? "black" : "white";
  const botLevel = Number(localStorage.getItem("bot_level")) || 1;
  const botName = `Computer (lvl ${botLevel})`;

  if (isVsBot) {
    if (botSide === "white")
      whitePlayer = { ...whitePlayer, name: botName, avatar: computerIcon };
    else blackPlayer = { ...blackPlayer, name: botName, avatar: computerIcon };
  }

  let bottomPlayer = userSide === "white" ? whitePlayer : blackPlayer;
  let topPlayer = userSide === "white" ? blackPlayer : whitePlayer;

  const renderPlayerCard = (player) => (
    <div
      className={`${styles["player-card"]} ${player.color === "White" ? styles["white-player"] : styles["black-player"]}`}
    >
      <img
        className={styles["player-avatar"]}
        src={player.avatar}
        alt={`${player.color} player`}
      />
      <div className={styles["player-info"]}>
        <span className={styles["player-color"]}>{player.color}</span>
        <span className={styles["player-name"]}>
          {player.name}

          {player.achievement && (
            <img
              src={getAchievementIcon(player)}
              className={styles["achievement-icon"]}
              alt=""
            />
          )}
        </span>
      </div>
    </div>
  );
  const playerColors = getConfiguredPlayerColors(
    appState.position?.[appState.position.length - 1],
  );
  const fourPlayerRoster = playerColors.map((color) => {
    const roomPlayer = appState.roomPlayers?.find(
      (player) => player.side === color,
    );
    const isCurrentSide = userSide === color;
    return {
      color,
      name:
        roomPlayer?.name ||
        (appState.isVsBot
          ? isCurrentSide
            ? user?.name || "Player"
            : botName
          : isCurrentSide
            ? user?.name || "Player"
            : "Waiting for player"),
      avatar:
        roomPlayer?.avatar ||
        (appState.isVsBot && !isCurrentSide
          ? computerIcon
          : isCurrentSide
            ? user?.avatar || accountIcon
            : accountIcon),
    };
  });
  const renderFourPlayerCard = (player) => (
    <div
      key={player.color}
      className={`${styles["player-card"]} ${styles["four-player-card"]}`}
      style={{ "--player-color": player.color }}
    >
      <img className={styles["player-avatar"]} src={player.avatar} alt="" />
      <div className={styles["player-info"]}>
        <span className={styles["player-color"]}>
          {t(`captured_pieces.${player.color}`)}
        </span>
        <span className={styles["player-name"]}>{player.name}</span>
      </div>
    </div>
  );
  const LEVEL_NAMES = {
    1: "bronze",
    2: "silver",
    3: "gold",
    4: "platinum",
  };

  const getAchievementIcon = (player) => {
    if (!player.achievement) return null;

    const parseSelectedAchievement = (value) => {
      if (!value) return { style: "bronze", piece: player.achievement };

      if (value.includes("_")) {
        const [style, ...pieceParts] = value.split("_");
        return { style, piece: pieceParts.join("_") };
      }

      const level = user?.achievements?.icons?.[value] ?? 0;
      return {
        style:
          ["", "bronze", "silver", "gold", "platinum"][Math.min(level, 4)] ||
          "bronze",
        piece: value,
      };
    };

    if (player.isOpponent) {
      return `${IMAGE_SRC.SRC_ACHIEVEMENTS}/${
        LEVEL_NAMES[player.achievementLevel] || "bronze"
      }_${player.achievement}.png`;
    }

    const selected = parseSelectedAchievement(user?.achievements?.selectedIcon);
    const piece = selected.piece || player.achievement;
    const style = selected.style || "bronze";

    return `${IMAGE_SRC.SRC_ACHIEVEMENTS}/${style}_${piece}.png`;
  };

  return (
    <article
      className={styles["wrapper"]}
      style={{ "--board-size": boardSize }}
    >
      <div className={styles["coordinates"]}>
        {isFourPlayer ? (
          <div className={styles["four-player-roster"]}>
            {fourPlayerRoster.map(renderFourPlayerCard)}
          </div>
        ) : (
          <div className={styles["players-container"]}>
            {renderPlayerCard(topPlayer)}
          </div>
        )}
        <div className={styles["chess-div"]}>
          <div
            className={styles["board-wrapper"]}
          >
            <div
              className={styles["chess-board"]}
              onMouseDown={handleMouseDown}
              onMouseUp={handleMouseUp}
              onContextMenu={(e) => e.preventDefault()}
            >
              {localStorage.getItem("chess_variant") !== "special" &&
                status !== "Ongoing" &&
                status !== "Promotion" &&
                window && (
                  <div className={styles["game-status-text"]}>
                    <h2>{gameStatusMessage()}</h2>
                    {status.endsWith(" wins") && (
                      <img
                        src={`${IMAGE_SRC.SRC_PIECES}/${status.replace(" wins", "").toLowerCase()}_king.png`}
                        alt={status.replace(" wins", "")}
                      />
                    )}
                    {user?._id && appState.movesList?.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate("/analysis", {
                            state: {
                              positions: appState.position,
                              moves: appState.movesList,
                              lastMoves: appState.lastMoveHistory,
                              castleDirections:
                                appState.castleDirectionHistory,
                              castleDirection: appState.castleDirection,
                              gameVariant:
                                localStorage.getItem("chess_variant"),
                              playerColor:
                                localStorage.getItem("chess_side") ||
                                appState.orientation,
                            },
                          })
                        }
                      >
                        {t("game_info_panel.analysis")}
                      </button>
                    )}
                    <button onClick={onClickStartNew}>
                      {t("game_info_panel.close")}
                    </button>
                  </div>
                )}
              <Pieces
                flipped={orientation === "black"}
                orientation={orientation}
                selectedPiece={props.selectedPiece}
                onPiecePlaced={props.onPiecePlaced}
              />
              <svg
                className={styles['arrows-svg']}
                viewBox="0 0 100 100"
              >
                {highlightedSquares.map((square, index) => {
                  const pt = getSquareCenter(square);
                  const cellSize = 100 / boardSize;

                  const x = parseFloat(pt.x) - cellSize / 2;
                  const y = parseFloat(pt.y) - cellSize / 2;

                  return (
                    <rect
                      key={`square-${index}`}
                      x={`${x}%`}
                      y={`${y}%`}
                      width={`${cellSize}%`}
                      height={`${cellSize}%`}
                      fill={squareColor}
                      fillOpacity="0.5"
                    />
                  );
                })}
                {arrows.map((arrow, index) => {
                  const startPt = getSquareCenter(arrow.start);
                  const endPt = getSquareCenter(arrow.end);
                  const geometry = getArrowGeometry(
                    startPt,
                    endPt,
                    boardSize,
                  );
                  return (
                    <React.Fragment key={index}>
                      <line
                        x1={geometry.start.x}
                        y1={geometry.start.y}
                        x2={geometry.shaftEnd.x}
                        y2={geometry.shaftEnd.y}
                        stroke={arrowColor}
                        strokeWidth={geometry.strokeWidth}
                        strokeLinecap="round"
                      />
                      <polygon
                        points={`${geometry.headStart.x},${geometry.headStart.y} ${geometry.tip.x},${geometry.tip.y} ${geometry.headEnd.x},${geometry.headEnd.y}`}
                        fill={arrowColor}
                      />
                    </React.Fragment>
                  );
                })}
              </svg>
            </div>
          </div>
          <div className={styles["promotion-div"]}>
            <Promotion />
          </div>
        </div>
        {!isFourPlayer && (
          <div className={styles["players-container"]}>
            {renderPlayerCard(bottomPlayer)}
          </div>
        )}
      </div>
    </article>
  );
};

export default ChessBoard;
