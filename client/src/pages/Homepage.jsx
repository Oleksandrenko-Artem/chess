import React, { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { findAllUsersThunk } from "../store/usersSlice";
import { IMAGE_SRC } from "../constants";
import Spinner from "../components/Spinner/Spinner";
import styles from "./Pages.module.scss";

const Homepage = () => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { users, isLoading } = useSelector((state) => state.users);
  useEffect(() => {
    dispatch(findAllUsersThunk());
  }, [dispatch]);
  return (
    <div className={styles.home}>
      <h2>{t("home.home_caption")}</h2>
      {isLoading ? (
        <Spinner />
      ) : (
        <div className={styles["users-table-wrapper"]}>
          <table className={styles.users}>
            <thead>
              <tr>
                <th>#</th>
                <th>{t("profile.rating")}</th>
                <th>{t("home.photo")}</th>
                <th>{t("home.name")}</th>
                <th>{t("statistic_panel.wins")}</th>
                <th>{t("statistic_panel.draws")}</th>
                <th>{t("statistic_panel.losses")}</th>
              </tr>
            </thead>
            <tbody>
              {[...(users || [])]
                .sort((a, b) => (b.rating || 0) - (a.rating || 0))
                .map((user, index) => (
                  <tr key={user._id || index}>
                    <td>{index + 1}</td>
                    <td>{user.rating}</td>
                    <td className={styles["home-page-user-photo"]}>
                      <img
                        src={
                          user.avatar || `${IMAGE_SRC.SRC_OTHER}/account.png`
                        }
                        alt="avatar"
                      />
                    </td>
                    <td>
                      <Link to={`/profile/${user._id}`}>{user.name}</Link>
                    </td>
                    <td>{user.multiWins || 0}</td>
                    <td>{user.multiDraws || 0}</td>
                    <td>{user.multiLoses || 0}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Homepage;
