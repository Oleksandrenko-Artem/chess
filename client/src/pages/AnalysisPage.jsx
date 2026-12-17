import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSelector } from "react-redux";
import { getPieceStyle } from "../helpers/getPieceImage";
import { getLastMove } from "../helpers/getLastMove";
import { getCastlingRookMove } from "../helpers/getCastlingRookMove";
import {
  getFourPlayerRealSquare,
  isFourPlayerGame,
} from "../helpers/fourPlayer";
import styles from "./AnalysisPage.module.scss";

const ENGINE_VARIANTS = new Set([
  "chess",
  "chess960",
  "shatranj",
  "shatranj960",
  "new_chess",
  "new_chess960",
  "shatranj_modern",
]);

const MOVE_QUALITIES = [
  "excellent",
  "good",
  "right",
  "normal",
  "inaccuracy",
  "mistake",
  "missedChance",
  "blunder",
];

const getMoveColor = (move, lastMove, previousPosition) => {
  if (move?.color) return move.color;

  const piece = previousPosition?.[lastMove?.fromRank]?.[lastMove?.fromFile];
  return piece?.split("_")[0] || null;
};

const getMoveAnnotation = (moveAnalysis) => {
  if (!moveAnalysis) return null;

  const {
    moveLoss,
    evaluationChange,
    uniqueBest,
    isSacrifice,
    missedChance,
    forcedMove,
  } = moveAnalysis;
  if (!Number.isFinite(moveLoss)) {
    return { symbol: "=", quality: "normal" };
  }
  if (isSacrifice) return { symbol: "!!", quality: "excellent" };
  if (forcedMove) return { symbol: "=", quality: "normal" };
  if (missedChance) return { symbol: "×", quality: "missedChance" };
  if (moveLoss > 300) return { symbol: "??", quality: "blunder" };
  if (moveLoss > 200) return { symbol: "?", quality: "mistake" };
  if (moveLoss > 100) return { symbol: "?!", quality: "inaccuracy" };
  if (uniqueBest) return { symbol: "!", quality: "good" };
  if (moveLoss <= 200 && evaluationChange > 0) {
    return { symbol: "+", quality: "right" };
  }
  return { symbol: "=", quality: "normal" };
};

const formatMoveLoss = (moveLoss) =>
  Number.isFinite(moveLoss) ? `${(moveLoss / 100).toFixed(2)}` : "=";

const formatSquare = (rank, file, boardSize) =>
  `${String.fromCharCode(97 + file)}${boardSize - rank}`;

export const selectBestMove = (moves) =>
  moves.reduce((best, move) => {
    if (!best) return move;
    if (move.isBrilliant !== best.isBrilliant) {
      return move.isBrilliant ? move : best;
    }
    if (move.isBrilliant) {
      const moveAdvantage = Number.isFinite(move.playerAdvantage)
        ? move.playerAdvantage
        : -Infinity;
      const bestAdvantage = Number.isFinite(best.playerAdvantage)
        ? best.playerAdvantage
        : -Infinity;
      if (moveAdvantage !== bestAdvantage) {
        return moveAdvantage > bestAdvantage ? move : best;
      }
      if (move.sacrificeValue !== best.sacrificeValue) {
        return move.sacrificeValue > best.sacrificeValue ? move : best;
      }
    }
    return move.moveLoss < best.moveLoss ? move : best;
  }, null);

const AnalysisPage = () => {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const user = useSelector((store) => store.users.user);
  const arrowId = useId().replace(/:/g, "");
  const boardRef = useRef(null);
  const castlingRookAnimationRef = useRef(null);
  const positions = state?.positions;
  const moves = state?.moves;
  const lastMoves = state?.lastMoves;
  const castleDirections = state?.castleDirections;
  const playerColor = state?.playerColor || "white";
  const gameVariant = state?.gameVariant || "chess";
  const [selectedPly, setSelectedPly] = useState(0);
  const previousSelectedPlyRef = useRef(selectedPly);
  const castlingAnimationTimerRef = useRef(null);
  const [analysis, setAnalysis] = useState([]);
  const [castlingRookAnimation, setCastlingRookAnimation] = useState(null);
  const [engineDepth, setEngineDepth] = useState(2);
  const [engineStatus, setEngineStatus] = useState("waiting");
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [engineError, setEngineError] = useState("");

  const hasGame =
    Array.isArray(positions) &&
    Array.isArray(moves) &&
    positions.length > 1 &&
    moves.length > 0;
  const analysisByPly = useMemo(
    () => new Map(analysis.map((result) => [result.index, result])),
    [analysis],
  );
  const board = hasGame ? positions[selectedPly] : null;
  const currentMove = selectedPly > 0 ? moves?.[selectedPly - 1] : null;
  const currentLastMove =
    selectedPly > 0
      ? lastMoves?.[selectedPly] ||
        getLastMove(
          positions[selectedPly - 1],
          positions[selectedPly],
          currentMove?.color,
        )
      : null;

  useEffect(
    () => () => {
      window.clearTimeout(castlingAnimationTimerRef.current);
    },
    [],
  );

  useLayoutEffect(() => {
    if (!castlingRookAnimation) return undefined;

    const animation = castlingRookAnimationRef.current?.animate(
      [
        {
          transform: `translate(${castlingRookAnimation.fromX}px, ${castlingRookAnimation.fromY}px)`,
        },
        { transform: "translate(0, 0)" },
      ],
      { duration: 220, easing: "ease-out" },
    );

    return () => animation?.cancel();
  }, [castlingRookAnimation?.key]);

  useLayoutEffect(() => {
    const previousSelectedPly = previousSelectedPlyRef.current;
    previousSelectedPlyRef.current = selectedPly;
    const plyDelta = selectedPly - previousSelectedPly;

    window.clearTimeout(castlingAnimationTimerRef.current);
    setCastlingRookAnimation(null);

    if (
      Math.abs(plyDelta) !== 1 ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) return;

    const movePly = Math.max(selectedPly, previousSelectedPly);
    const move =
      lastMoves?.[movePly] ||
      getLastMove(
        positions[movePly - 1],
        positions[movePly],
        moves?.[movePly - 1]?.color,
      );
    if (!move) return;
    const isForward = plyDelta > 0;
    const fromRank = isForward ? move.fromRank : move.toRank;
    const fromFile = isForward ? move.fromFile : move.toFile;
    const toRank = isForward ? move.toRank : move.fromRank;
    const toFile = isForward ? move.toFile : move.fromFile;

    const boardElement = boardRef.current;
    const previousPosition = positions[movePly - 1];
    const nextPosition = positions[movePly];
    const kingMove = {
      fromRank,
      fromFile,
      toRank,
      toFile,
    };
    const rookMove = getCastlingRookMove(
      previousPosition,
      nextPosition,
      move,
    );
    const sourceSquare = boardElement?.querySelector(
      `[data-square="${fromRank},${fromFile}"]`,
    );
    const targetSquare = boardElement?.querySelector(
      `[data-square="${toRank},${toFile}"]`,
    );
    const movingKing = targetSquare?.querySelector("img");
    const kingAnimation =
      sourceSquare && targetSquare && movingKing
        ? movingKing.animate(
            [
              {
                transform: `translate(${
                  sourceSquare.getBoundingClientRect().left -
                  targetSquare.getBoundingClientRect().left
                }px, ${
                  sourceSquare.getBoundingClientRect().top -
                  targetSquare.getBoundingClientRect().top
                }px)`,
              },
              { transform: "translate(0, 0)" },
            ],
            { duration: 220, easing: "ease-out" },
          )
        : null;

    if (rookMove) {
      const animationMove = isForward
        ? rookMove
        : {
            fromRank: rookMove.toRank,
            fromFile: rookMove.toFile,
            toRank: rookMove.fromRank,
            toFile: rookMove.fromFile,
          };
      const rookSourceSquare = boardElement?.querySelector(
        `[data-square="${animationMove.fromRank},${animationMove.fromFile}"]`,
      );
      const rookTargetSquare = boardElement?.querySelector(
        `[data-square="${animationMove.toRank},${animationMove.toFile}"]`,
      );
      const rookSquare = isForward ? rookTargetSquare : rookSourceSquare;
      const rookElement = rookSquare?.querySelector("img");

      if (rookSourceSquare && rookTargetSquare && rookElement) {
        const boardRect = boardElement.getBoundingClientRect();
        const sourceRect = rookSourceSquare.getBoundingClientRect();
        const targetRect = rookTargetSquare.getBoundingClientRect();
        const pieceRect = rookElement.getBoundingClientRect();

        const animationKey = `${selectedPly}-${animationMove.fromRank}-${animationMove.fromFile}`;
        setCastlingRookAnimation({
          key: animationKey,
          src: rookElement.src,
          alt: rookElement.alt,
          hiddenSquare: `${isForward
            ? animationMove.toRank
            : animationMove.fromRank},${
            isForward ? animationMove.toFile : animationMove.fromFile
          }`,
          left:
            targetRect.left -
            boardRect.left -
            boardElement.clientLeft +
            (targetRect.width - pieceRect.width) / 2,
          top:
            targetRect.top -
            boardRect.top -
            boardElement.clientTop +
            (targetRect.height - pieceRect.height) / 2,
          width: pieceRect.width,
          height: pieceRect.height,
          fromX: sourceRect.left - targetRect.left,
          fromY: sourceRect.top - targetRect.top,
        });
        castlingAnimationTimerRef.current = window.setTimeout(
          () => setCastlingRookAnimation(null),
          260,
        );
      }
    }

    return () => {
      kingAnimation?.cancel();
    };
  }, [
    selectedPly,
    lastMoves,
    positions,
    moves,
  ]);
  const currentMoveAnalysis =
    selectedPly > 0 ? analysisByPly.get(selectedPly - 1) : null;
  const currentMoveColor =
    currentMove && selectedPly > 0
      ? getMoveColor(
          currentMove,
          currentLastMove,
          positions[selectedPly - 1],
        )
      : null;
  const currentMoveLoss = currentMoveAnalysis?.moveLoss;
  const currentAnnotation = getMoveAnnotation(currentMoveAnalysis);
  const shouldShowAlternativeArrows =
    currentMoveLoss > 100 && !currentMoveAnalysis?.isSacrifice;
  const recommendedMove =
    shouldShowAlternativeArrows ? currentMoveAnalysis?.bestMove : null;
  const opponentMove =
    shouldShowAlternativeArrows ? currentMoveAnalysis?.opponentMove : null;
  const isCurrentMoveByPlayer = currentMoveColor === playerColor;
  const recommendedMoveArrowColor =
    isCurrentMoveByPlayer ? styles.playerMoveArrow : styles.opponentMoveArrow;
  const opponentMoveArrowColor =
    isCurrentMoveByPlayer ? styles.opponentMoveArrow : styles.playerMoveArrow;
  const recommendedMoveArrowHeadColor = isCurrentMoveByPlayer
    ? "#39d878"
    : "#f25555";
  const opponentMoveArrowHeadColor = isCurrentMoveByPlayer
    ? "#f25555"
    : "#39d878";

  useEffect(() => {
    if (!hasGame) return undefined;
    if (!ENGINE_VARIANTS.has(gameVariant)) {
      setEngineStatus("unsupported");
      return undefined;
    }

    setEngineStatus("analyzing");
    setEngineError("");
    setAnalysis([]);
    setProgress({ completed: 0, total: moves.length });

    const worker = new Worker(
      new URL("../components/Pieces/chessWorker.js", import.meta.url),
      { type: "module" },
    );

    worker.onmessage = ({ data }) => {
      if (data.type === "analysis-progress") {
        setProgress({
          completed: data.completed,
          total: data.total,
        });
        if (data.result) {
          setAnalysis((current) => [
            ...current.filter((result) => result.index !== data.result.index),
            data.result,
          ]);
        }
        return;
      }

      if (data.type === "analysis-result") {
        setAnalysis(data.results);
        setEngineStatus("complete");
      }
    };

    worker.onerror = (event) => {
      setEngineError(event.message || "Unknown worker error");
      setEngineStatus("error");
      worker.terminate();
    };

    worker.postMessage({
      type: "analyze-game",
      positions,
      moves,
      lastMoves,
      castleDirections,
      castleDirection: state?.castleDirection,
      gameVariant,
      depth: engineDepth,
    });

    return () => worker.terminate();
  }, [
    hasGame,
    positions,
    moves,
    lastMoves,
    castleDirections,
    state?.castleDirection,
    gameVariant,
    engineDepth,
  ]);

  const changePly = (nextPly) => {
    setSelectedPly(Math.max(0, Math.min(moves.length, nextPly)));
  };

  const moveRows = hasGame
    ? moves.map((move, index) => {
        const ply = index + 1;
      const lastMove =
        lastMoves?.[ply] ||
        getLastMove(positions[index], positions[index + 1], move?.color);
        const color = getMoveColor(
          move,
        lastMove,
          positions[index],
        );
        const moveAnalysis = analysisByPly.get(index);
        const moveLoss = moveAnalysis?.moveLoss;
        return {
          index,
          ply,
          moveNumber: Math.floor(index / 2) + 1,
          color,
          notation:
            typeof move === "string" ? move : move?.text || "—",
          hasAnalysis: Boolean(moveAnalysis),
          moveLoss,
          isBrilliant: Boolean(moveAnalysis?.isSacrifice),
          playerAdvantage: moveAnalysis?.playerAdvantage,
          sacrificeValue: moveAnalysis?.sacrificeValue || 0,
          annotation: getMoveAnnotation(moveAnalysis),
        };
      })
    : [];
  const moveQualityCounts = {
    white: Object.fromEntries(MOVE_QUALITIES.map((quality) => [quality, 0])),
    black: Object.fromEntries(MOVE_QUALITIES.map((quality) => [quality, 0])),
  };
  moveRows.forEach(({ color, annotation }) => {
    if (moveQualityCounts[color] && annotation) {
      moveQualityCounts[color][annotation.quality] += 1;
    }
  });
  const rankedMoves = moveRows.filter((move) =>
    Number.isFinite(move.moveLoss),
  );
  const playerMoves = rankedMoves.filter((move) => move.color === playerColor);
  const bestMove = selectBestMove(playerMoves);
  const worstMove = playerMoves.reduce(
    (worst, move) => (!worst || move.moveLoss > worst.moveLoss ? move : worst),
    null,
  );

  const renderBoard = () => {
    if (!board) return null;

    const boardSize = board.length;
    const flipped = playerColor === "black";
    const fourPlayer = isFourPlayerGame(gameVariant);
    const getArrowPoint = (rank, file) => {
      const displayRank = flipped ? boardSize - 1 - rank : rank;
      const displayFile = flipped ? boardSize - 1 - file : file;
      return {
        x: ((displayFile + 0.5) / boardSize) * 100,
        y: ((displayRank + 0.5) / boardSize) * 100,
      };
    };
    const getMoveArrowPoints = (move) => {
      if (!move) return null;
      return {
        start: getArrowPoint(move.fromRank, move.fromFile),
        end: getArrowPoint(move.toRank, move.toFile),
      };
    };
    const recommendedArrow = getMoveArrowPoints(recommendedMove);
    const opponentArrow = getMoveArrowPoints(opponentMove);
    const formatArrowMove = (move) =>
      `${formatSquare(move.fromRank, move.fromFile, boardSize)}-${formatSquare(
        move.toRank,
        move.toFile,
        boardSize,
      )}`;

    return (
      <div
        ref={boardRef}
        className={styles.board}
        style={{ "--analysis-board-size": boardSize }}
        aria-label={t("analysis.board")}
      >
        {Array.from({ length: boardSize }, (_, displayRank) =>
          Array.from({ length: boardSize }, (_, displayFile) => {
            const [rank, file] = fourPlayer
              ? getFourPlayerRealSquare(
                  displayRank,
                  displayFile,
                  playerColor,
                  boardSize,
                )
              : flipped
                ? [boardSize - 1 - displayRank, boardSize - 1 - displayFile]
                : [displayRank, displayFile];
            const piece = board[rank]?.[file];
            const isCurrentFrom =
              currentLastMove?.fromRank === rank &&
              currentLastMove?.fromFile === file;
            const isCurrentTo =
              currentLastMove?.toRank === rank &&
              currentLastMove?.toFile === file;
            const pieceColor = piece?.split("_")[0];
            const hidePiece =
              castlingRookAnimation?.hiddenSquare === `${rank},${file}`;

            return (
              <div
                data-square={`${rank},${file}`}
                className={`${styles.square} ${
                  (rank + file) % 2 === 0
                    ? styles.lightSquare
                    : styles.darkSquare
                } ${isCurrentFrom || isCurrentTo ? styles.lastMoveSquare : ""}`}
                key={`${rank}-${file}`}
              >
                {displayFile === 0 && (
                  <span className={styles.rankCoordinate}>
                    {boardSize - rank}
                  </span>
                )}
                {displayRank === boardSize - 1 && (
                  <span className={styles.fileCoordinate}>
                    {String.fromCharCode(97 + file)}
                  </span>
                )}
                {piece && (
                  <img
                    className={`${styles.piece} ${
                      piece.endsWith("pawn") || piece.endsWith("soldier")
                        ? styles.pawn
                        : ""
                    }`}
                    src={getPieceStyle(piece, pieceColor === playerColor, user)}
                    alt={piece.replace("_", " ")}
                    draggable="false"
                    style={hidePiece ? { visibility: "hidden" } : undefined}
                  />
                )}
                {isCurrentTo && currentAnnotation && (
                  <span
                    className={`${styles.annotationBadge} ${
                      styles[currentAnnotation.quality]
                    }`}
                    aria-label={t(`analysis.${currentAnnotation.quality}`)}
                    title={t(`analysis.${currentAnnotation.quality}`)}
                  >
                    {currentAnnotation.symbol}
                  </span>
                )}
              </div>
            );
          }),
        )}
        {castlingRookAnimation && (
          <img
            key={castlingRookAnimation.key}
            ref={castlingRookAnimationRef}
            className={styles.castlingRookAnimation}
            src={castlingRookAnimation.src}
            alt={castlingRookAnimation.alt}
            aria-hidden="true"
            draggable="false"
            style={{
              left: castlingRookAnimation.left,
              top: castlingRookAnimation.top,
              width: castlingRookAnimation.width,
              height: castlingRookAnimation.height,
            }}
          />
        )}
        {(recommendedMove || opponentMove) && !fourPlayer && (
          <svg
            className={styles.bestMoveArrow}
            viewBox="0 0 100 100"
            role="img"
            aria-label={[
              recommendedMove &&
                `${t("analysis.best_alternative")}: ${formatArrowMove(
                  recommendedMove,
                )}`,
              opponentMove &&
                `${t("analysis.opponent_response")}: ${formatArrowMove(
                  opponentMove,
                )}`,
            ]
              .filter(Boolean)
              .join(". ")}
          >
            <defs>
              <marker
                id={`${arrowId}-best-move-arrow-head`}
                markerWidth="4"
                markerHeight="3"
                refX="2"
                refY="1.5"
                orient="auto"
              >
                <polygon
                  points="0 0, 4 1.5, 0 3"
                  fill={recommendedMoveArrowHeadColor}
                />
              </marker>
              <marker
                id={`${arrowId}-opponent-move-arrow-head`}
                markerWidth="4"
                markerHeight="3"
                refX="2"
                refY="1.5"
                orient="auto"
              >
                <polygon
                  points="0 0, 4 1.5, 0 3"
                  fill={opponentMoveArrowHeadColor}
                />
              </marker>
            </defs>
            {recommendedArrow && (
              <line
                className={recommendedMoveArrowColor}
                x1={recommendedArrow.start.x}
                y1={recommendedArrow.start.y}
                x2={recommendedArrow.end.x}
                y2={recommendedArrow.end.y}
                strokeWidth="6"
                markerEnd={`url(#${arrowId}-best-move-arrow-head)`}
              />
            )}
            {opponentArrow && (
              <line
                className={opponentMoveArrowColor}
                x1={opponentArrow.start.x}
                y1={opponentArrow.start.y}
                x2={opponentArrow.end.x}
                y2={opponentArrow.end.y}
                strokeWidth="6"
                markerEnd={`url(#${arrowId}-opponent-move-arrow-head)`}
              />
            )}
          </svg>
        )}
      </div>
    );
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{t("analysis.eyebrow")}</p>
          <h1>{t("analysis.title")}</h1>
          <p>{t("analysis.description")}</p>
        </div>
        <button type="button" onClick={() => navigate(-1)}>
          {t("analysis.back")}
        </button>
      </header>

      {!hasGame ? (
        <p className={styles.empty}>{t("analysis.no_game")}</p>
      ) : (
        <>
          <section className={styles.summary}>
            {[
              {
                move: bestMove,
                label: "analysis.best_move",
                style: styles.best,
              },
              {
                move: worstMove,
                label: "analysis.worst_move",
                style: styles.worst,
              },
            ].map(({ move, label, style }) =>
              move ? (
                <button
                  type="button"
                  className={`${styles.summaryCard} ${style}`}
                  key={label}
                  onClick={() => changePly(move.ply)}
                >
                  <span>{t(label)}</span>
                  <strong>
                    {move.moveNumber}.{move.color === "black" ? ".." : ""}{" "}
                    {move.notation}
                  </strong>
                  <span>
                    {formatMoveLoss(move.moveLoss)} {t("analysis.pawns")}
                  </span>
                </button>
              ) : null,
            )}
          </section>
          <div className={styles.analysisLayout}>
            <section className={styles.boardPanel}>
              {renderBoard()}
              <div className={styles.navigation}>
                <button
                  type="button"
                  onClick={() => changePly(0)}
                  disabled={selectedPly === 0}
                  aria-label={t("analysis.first_move")}
                >
                  |&lt;
                </button>
                <button
                  type="button"
                  onClick={() => changePly(selectedPly - 1)}
                  disabled={selectedPly === 0}
                  aria-label={t("analysis.previous_move")}
                >
                  &lt;
                </button>
                <span>
                  {t("analysis.ply_counter", {
                    current: selectedPly,
                    total: moves.length,
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => changePly(selectedPly + 1)}
                  disabled={selectedPly === moves.length}
                  aria-label={t("analysis.next_move")}
                >
                  &gt;
                </button>
                <button
                  type="button"
                  onClick={() => changePly(moves.length)}
                  disabled={selectedPly === moves.length}
                  aria-label={t("analysis.last_move")}
                >
                  &gt;|
                </button>
              </div>
              <input
                className={styles.moveSlider}
                type="range"
                min="0"
                max={moves.length}
                value={selectedPly}
                onChange={(event) => changePly(Number(event.target.value))}
                aria-label={t("analysis.move_slider")}
              />
              <div className={styles.currentMove}>
                {currentMove ? (
                  <>
                    <strong>
                      {typeof currentMove === "string"
                        ? currentMove
                        : currentMove.text}
                    </strong>
                    {currentAnnotation && (
                      <span
                        className={`${styles.annotationBadge} ${
                          styles[currentAnnotation.quality]
                        }`}
                      >
                        {currentAnnotation.symbol}
                      </span>
                    )}
                    <span>
                      {Number.isFinite(currentMoveLoss)
                        ? `${formatMoveLoss(currentMoveLoss)} ${t("analysis.pawns")}`
                        : currentMoveAnalysis
                          ? "="
                          : t("analysis.engine_pending")}
                    </span>
                    {recommendedMove && (
                      <span className={styles.bestAlternative}>
                        {t("analysis.best_alternative")}:{" "}
                        {formatSquare(
                          recommendedMove.fromRank,
                          recommendedMove.fromFile,
                          board.length,
                        )}
                        -
                        {formatSquare(
                          recommendedMove.toRank,
                          recommendedMove.toFile,
                          board.length,
                        )}
                      </span>
                    )}
                  </>
                ) : (
                  <span>{t("analysis.start_position")}</span>
                )}
              </div>
              <section className={styles.moveStats}>
                <h3>{t("analysis.quality_counts")}</h3>
                <div className={styles.qualityHeader}>
                  <span />
                  <span>{t("captured_pieces.white")}</span>
                  <span>{t("captured_pieces.black")}</span>
                </div>
                {MOVE_QUALITIES.map((quality) => (
                  <div className={styles.qualityRow} key={quality}>
                    <span
                      className={`${styles.qualityLabel} ${styles[quality]}`}
                    >
                      {t(`analysis.${quality}`)}
                    </span>
                    <span>{moveQualityCounts.white[quality]}</span>
                    <span>{moveQualityCounts.black[quality]}</span>
                  </div>
                ))}
              </section>
            </section>
            <aside className={styles.movePanel}>
              <div className={styles.engineStatus} aria-live="polite">
                <label className={styles.depthControl}>
                  {t("analysis.depth")}
                  <select
                    value={engineDepth}
                    onChange={(event) =>
                      setEngineDepth(Number(event.target.value))
                    }
                  >
                    <option value={1}>{t("analysis.depth_shallow")}</option>
                    <option value={2}>{t("analysis.depth_fast")}</option>
                    <option value={3}>{t("analysis.depth_deep")}</option>
                    <option value={4}>{t("analysis.depth_deeper")}</option>
                    <option value={5}>{t("analysis.depth_very_deep")}</option>
                  </select>
                </label>
                {engineStatus === "analyzing" &&
                  t("analysis.engine_progress", {
                    ...progress,
                    depth: engineDepth,
                  })}
                {engineStatus === "complete" &&
                  t("analysis.engine_complete", { depth: engineDepth })}
                {engineStatus === "unsupported" &&
                  t("analysis.engine_unsupported")}
                {engineStatus === "error" &&
                  t("analysis.engine_error", { message: engineError })}
              </div>
              <div className={styles.moveList}>
                {moveRows.map((row) => (
                  <button
                    type="button"
                    className={`${styles.moveRow} ${
                      selectedPly === row.ply ? styles.selectedMove : ""
                    }`}
                    key={row.index}
                    onClick={() => changePly(row.ply)}
                  >
                    <span className={styles.moveNumber}>
                      {row.moveNumber}.{row.color === "black" ? ".." : ""}
                    </span>
                    <span className={styles.moveText}>{row.notation}</span>
                    {row.annotation && (
                      <span
                        className={`${styles.moveAnnotation} ${
                          styles[row.annotation.quality]
                        }`}
                        title={t(`analysis.${row.annotation.quality}`)}
                      >
                        {row.annotation.symbol}
                      </span>
                    )}
                    <span className={styles.moveLoss}>
                      {row.hasAnalysis ? formatMoveLoss(row.moveLoss) : ""}
                    </span>
                  </button>
                ))}
              </div>
              <p className={styles.note}>{t("analysis.method")}</p>
            </aside>
          </div>
        </>
      )}
    </main>
  );
};

export default AnalysisPage;
