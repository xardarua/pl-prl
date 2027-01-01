// ==UserScript==
// @name        PornoLab: Picture Revival Log
// @match       https://pornolab.net/forum/viewtopic.php*
// @match       https://pornolab.net/forum/profile.php?mode=viewprofile&u=*
// @grant       GM_getValue
// @grant       GM_setValue
// @grant       GM_setClipboard
// @version     0.41
// ==/UserScript==
(() => {
  const LOG_TOPIC_ID = 2825010;
  const POST_BYTES_LIMIT = 195*1000;
  const POSTERS_FOR_TOPIC = 5;
  const MIN_DOWNLOADED = 1;
  const MOPEN_NUM = 5;
  const GROUP_ID = 105291;
  const NEWBIE_BONUS = 100;
  let REWARDS;
  function init() {
    LinkPicker.init();
    Viewer.init();
    Rewarder.init();
    REWARDS = {
      [Log.TYPE_REVIVAL_PS]: {
        mcount: 1,
        msize: 1,
        mreward: 1.1,
        preward: 0,
        newbie: {
          mcount: 1,
          mreward: 1.2,
          msize: 1,
          preward: 0,
        }
      },
      [Log.TYPE_REVIVAL_M]: {
        mcount: 2,
        msize: 1,
        mreward: 1.1,
        preward: 0,
        newbie: {
          mcount: 2,
          mreward: 1.2,
          msize: 1,
          preward: 0,
        }
      },
      [Log.TYPE_REVIVAL_OS]: {
        mcount: 1,
        msize: 1,
        mreward: 1,
        preward: 0
      },
      [Log.TYPE_REVIVAL_OP]: {
        mcount: 0,
        msize: 0,
        mreward: 0,
        preward: 100*1024*1024
      }
    };
  }
  const LinkPicker = (() => {
    let state;
    let post;
    let opened;
    let lindex;
    function init() {
      function button(context) {
        $(".post_btn_1", context).prepend(
          $("<a>")
            .text("[prl]")
            .addClass("txtb")
            .attr("href", "#")
            .click(click)
            .contextmenu(listingClick),
          "\xA0 ");
      }
      document.addEventListener("ple-new-post", (event) => {
        button(event.detail.post);
      });
      button();
    }
    function click(event) {
      event.preventDefault();
      let button = $(event.currentTarget);
      let bpost = button.closest("tbody");
      if (isHeadPost(bpost)) {
        alert("Не нажимайте эту кнопку в заглавном посте.");
        return;
      }
      if (!state) {
        state = "picking";
        lindex = null;
        opened = new Map();
        window.addEventListener("pla-prl-event", message);
        button.css("font-weight", "bold");
        css();
        post = bpost;
        let links = post.find(".post_body .postLink");
        links.click((event) => {
          event.preventDefault();
          let link = event.currentTarget;
          let win = window.open(link.href);
          opened.set(win, link);
        });
        $("<span class='pla-prl-markers'>")
          .append(
            " (",
            $("<span class='a-like'>постер+скринлист</span>")
              .attr("data-type", Log.TYPE_REVIVAL_PS),
            ", ",
            $("<span class='a-like'>скринлист</span>")
              .attr("data-type", Log.TYPE_REVIVAL_OS),
            ", ",
            $("<span class='a-like'>только постер</span>")
              .attr("data-type", Log.TYPE_REVIVAL_OP),
            ", ",
            $("<span class='a-like'>от модератора</span>")
              .attr("data-type", Log.TYPE_REVIVAL_M),
            ", ",
            $("<span class='a-like'>не учитывать</span>")
              .attr("data-type", Log.TYPE_NOT_COUNT),
            ")")
          .click(mark)
          .find(".a-like").on("mouseenter", (event) => {
            if (event.buttons === 1) event.currentTarget.click();
          }).end()
          .insertAfter(links);
        $(".post_btn_1", post).prepend(
          $("<a>")
            .text(`[open ${MOPEN_NUM}]`)
            .addClass("txtb pla-prl-mopener")
            .attr("href", "#")
            .click(mopen),
          "\xA0 ");
      } else if (state === "picking") {
        if (!post.has(button).length) return;
        state = "busy";
        let links = [];
        post.find(".pla-prl-markers").each((i, markers) => {
          markers = $(markers);
          let type = markers.find(".pla-prl-picked").attr("data-type");
          if (type) links.push([type, markers.prev(".postLink").get(0).href]);
        });
        if (links.filter(l => l[0] === Log.TYPE_REVIVAL_M).length &&
            links.filter(l => l[0] !== Log.TYPE_REVIVAL_M).length) {
          alert("Нельзя сочетать отметки M и не M!");
          state = "picking";
          return;
        }
        let shadow = new Shadow();
        Log.revival(post, links)
          .catch((error) => {
            alert(error.toString());
          })
          .finally(() => {
            post.find(".pla-prl-markers").remove();
            post = null;
            state = null;
            lindex = null;
            opened = null;
            window.removeEventListener("pla-prl-event", message);
            $(".pla-prl-mopener", post).remove();
            button.css("font-weight", "");
            shadow.remove();
          });
      }
    }
    function message(event) {
      if (!event.detail) return;
      let link = opened.get(event.detail.win);
      if (!link) return;
      let box = $(link).next(".pla-prl-markers");
      let type = event.detail.type;
      if (type === "unmark") {
        unmark(box);
      } else {
        type = ({"full": Log.TYPE_REVIVAL_PS,
                 "screens": Log.TYPE_REVIVAL_OS,
                 "poster": Log.TYPE_REVIVAL_OP})[type];
        box.find(`span[data-type='${type}']:not(.pla-prl-picked)`).click();
      }
    }
    function css() {
      if (css.done) return;
      $("<style>").text(`
        .pla-prl-picked {font-weight: bold;}
        .pla-prl-markers:not(.pla-prl-selection) .a-like {
          color: grey !important
        }
      `).appendTo(document.head);
      css.done = true;
    }
    function mark(event) {
      event.preventDefault();
      let box = $(event.currentTarget);
      let target = $(event.target);
      let picked = target.hasClass("pla-prl-picked");
      box.find(".pla-prl-picked").removeClass("pla-prl-picked");
      if (!picked) target.addClass("pla-prl-picked");
      if (box.find(".pla-prl-picked").length) {
        box.addClass("pla-prl-selection");
      } else {
        box.removeClass("pla-prl-selection");
      }
    }
    function unmark(box) {
      box.find(".pla-prl-picked").removeClass("pla-prl-picked");
      box.removeClass("pla-prl-selection");
    }
    function mopen(event) {
      event.preventDefault();
      if (lindex === null)
        lindex = 0;
      else if (lindex === 0 && !confirm("Все открыты. Начать сначала?"))
        return;
      let origin = document.location.origin + "/";
      let links = post.find(".post_body .postLink")
          .filter((i, a) => a.href.startsWith(origin));
      let open = links.slice(lindex, lindex + MOPEN_NUM).click();
      lindex = ((lindex + open.length) % links.length) || 0;
    }
    function listingClick(event) {
      event.preventDefault();
      let bpost = $(event.currentTarget).closest("tbody");
      if (listingCache) {
        Notification.show($("<span>").append(
          "Лог PRL взят из кэша. ",
          $("<span>").addClass("a-like").text("Нажмите").click((event) => {
            listingCache = null;
            Notification.remove(event.currentTarget);
          }),
          " для сброса кэша."), "lcache");
      }
      let shadow = new Shadow();
      listingShow(bpost)
        .catch((error) => {
          alert(error.toString());
        })
        .finally(() => {
          shadow.remove();
        });
    }
    let listingCache;
    async function listingShow(post) {
      let summary = listingCache;
      if (!summary) {
        summary = await Log.summarize(await Log.loadEntries());
        listingCache = summary;
      }
      let doc = document.implementation.createHTMLDocument();
      let links = post.find(".post_body .postLink").toArray();
      for (let link of links) {
        if (!/https?:\/\/pornolab\.net\//.test(link.href)) continue;
        let topicId = getId("t", link.href, true);
        if (!topicId) {
          doc.documentElement.innerHTML = await jqAjax("get", link.href);
          topicId = getTopicId(doc);
        }
        let info = Log.topicTextInfo(topicId, summary);
        if (!info) continue;
        link.textContent = info.user + " | " + info.type + " | " + info.time;
      }
    }
    return {init};
  })();
  const Rewarder = (() => {
    function init() {
      if (document.location.pathname !== "/forum/profile.php") return;
      $("<span>[ <a class='med' href='#'>Наградить</a> ]</span>")
        .css({margin: "1em 0", display: "block"})
        .insertBefore("#avatar-img ~ h4.bw_TB")
        .children()
        .click((event) => {
          event.preventDefault();
          let shadow = new Shadow();
          prompt()
            .catch((error) => {
              alert(error.toString());
            })
            .finally(() => {
              shadow.remove();
            });
        });
    }
    async function prompt() {
      let downloaded = getDownloadedInBytes();
      if (downloaded <= MIN_DOWNLOADED) {
        alert("В скачанном уже минимальный объем.");
        return;
      }
      let userId = getUserIdFromProfile();
      let {users} = await Log.summarize(await Log.loadEntries());
      let info = users.get(userId);
      if (!info) {
        alert("Не за что награждать.");
        return;
      }
      let rewardSize = info.bounty - info.rewarded;
      if (downloaded - rewardSize < MIN_DOWNLOADED)
        rewardSize = downloaded - MIN_DOWNLOADED;
      if (!rewardSize) {
        alert("Не за что награждать.");
        return;
      }
      downloaded -= rewardSize;
      if (!ask(downloaded, rewardSize)) return;
      $("#u_down_total").trigger("dblclick");
      $("#u_down_total .editable-value").val(downloaded.toString() + " B");
      $("#u_down_total .editable-submit").click();
      await Log.reward(userId, rewardSize);
    }
    function ask(downloaded, rewardSize) {
      let power = getDownloadedUnitPower();
      let downloadedText = pad(formatSize(downloaded, 3, power), 12);
      let rewardSizeText = pad(formatSize(rewardSize, 3, power), 12);
      return window.confirm(`Награда: ${rewardSizeText} (${rewardSize} B)\n` +
                            `Остаток: ${downloadedText} (${downloaded} B)\n`);
    }
    return {init};
  })();
  const Log = (() => {
    const TYPE_REVIVAL_PS = "1";
    const TYPE_REWARD = "2";
    const TYPE_REVIVAL_OS = "3";
    const TYPE_REVIVAL_OP = "4";
    const TYPE_REVIVAL_M = "5";
    const TYPE_NOT_COUNT = "9";
    const REVIVAL_TYPES = new Set([TYPE_REVIVAL_PS, TYPE_REVIVAL_OS,
                                   TYPE_REVIVAL_OP, TYPE_REVIVAL_M]);
    async function revival(post, targets) {
      if (!targets.length) {
        alert("Не выбрано ни одной ссылки.");
        return;
      }
      let topics = [];
      let warnings = [];
      let doc = document.implementation.createHTMLDocument();
      for (let [type, url] of targets) {
        if (!REVIVAL_TYPES.has(type) && type !== TYPE_NOT_COUNT) {
          throw new Error("Unknown type: " + type);
        }
        doc.documentElement.innerHTML = await jqAjax("get", url);
        if ($(".mrg_16:contains(Тема не найдена)", doc).length) {
          warnings.push(url + " - тема не найдена");
          continue;
        }
        if ($(".pg:contains(Пред.)", doc).length) {
          url = $("#topic-title", doc).prop("href");
          doc.documentElement.innerHTML = await jqAjax("get", url);
        }
        topics.push({type: type,
                     topicId: getTopicId(doc),
                     torSize: Math.ceil(getContentSize(doc))});
      }
      let message = `Юзер: ${getUserNameFromPost(post)}\n` +
          `Раздач: ${topics.length}\n\nСохранить в лог?`;
      if (warnings.length) {
        message += "\n\nПредупреждения:\n" + warnings.join("\n");
      }
      if (!confirm(message)) return;
      let userId = Number(getUserIdFromPost(post));
      for (let topic of topics) {
        let reanId = await getScreensVoteOwner(topic.topicId);
        if (reanId && reanId !== userId) {
          throw new Error(
            `Юзер ${userId} попытался взять раздачу ${topic.topicId},` +
            ` которая закреплена за юзером ${reanId} в Screens Vote!`);
        }
      }
      for (let topic of topics) {
        await removeFromScreensVote(topic.topicId);
      }
      topics = topics.filter(t => t.type !== TYPE_NOT_COUNT);
      let helpPostId = getPostId(post.get(0));
      let modId = getSelfId();
      let time = Date.now();
      let entries = topics.map(t => [t.type, time, t.topicId, t.torSize,
                                     helpPostId, userId, modId].join(","))
      await append(entries.join("\n"));
    }
    async function reward(userId, rewardSize) {
      let adminId = getSelfId();
      let time = Date.now();
      let type = TYPE_REWARD;
      let entry = [type, time, rewardSize, userId, adminId].join(",");
      await append(entry);
    }
    function parse(entry) {
      let type = entry[0];
      if (REVIVAL_TYPES.has(type)) {
        let [type, time, topicId, torSize, helpPostId, userId, modId] = entry;
        time = Number(time);
        torSize = Number(torSize);
        return {type, time, topicId, torSize, helpPostId, userId, modId}
      } else if (type === TYPE_REWARD) {
        let [type, time, rewardSize, userId, adminId] = entry;
        time = Number(time);
        rewardSize = Number(rewardSize);
        return {type, time, rewardSize, userId, adminId};
      } else {
        throw new Error("Unknown entry type: " + type);
      }
    }
    async function append(text) {
      let postId = await getLastPostFrom(getSelfId(), LOG_TOPIC_ID);
      if (postId) {
        let data = await getPostEditFormData(postId);
        let message = data.get("message") + "\n" + text;
        if (cp1251.encode(message, true).length < POST_BYTES_LIMIT) {
          data.set("message", message);
          await updatePost(data);
        } else {
          await sendPost(LOG_TOPIC_ID, text);
        }
      } else {
        await sendPost(LOG_TOPIC_ID, text);
      }
    }
    async function loadEntries() {
      let url = document.location.origin + "/forum/viewtopic.php?t=" +
          LOG_TOPIC_ID;
      let doc = document.implementation.createHTMLDocument();
      let entries = [];
      let visited = new Set();
      while (url && !visited.has(url)) {
        visited.add(url);
        doc.documentElement.innerHTML = await jqAjax("get", url);
        $(".post_body", doc).each((i, post) => {
          if (isHeadPost($(post).closest("tbody"))) return;
          let text = post.textContent.trim();
          if (!text) return;
          for (let line of text.split("\n")) {
            line = line.trim();
            if (line) entries.push(line.split(","));
          }
        });
        let nextHref = $("a.pg:contains(След.), .pg a:contains(След.)", doc)
          .first()
          .attr("href");
        url = nextHref ? new URL(nextHref, url).href : null;
      }
      return entries.map(parse);
    }
    async function summarize(entries, range) {
      entries.sort((a, b) => compareNum(a.time, b.time));
      let dedup = new Set();
      let usersInfo = new Map();
      let topicsInfo = new Map();
      let globalInfo = {lastRewardTime: 0};
      for (let entry of entries) {
        let {type, userId, time} = entry;
        let user = usersInfo.get(userId)
        if (!user) {
          user = {
            topics: 0,
            full: 0,
            screens: 0,
            posters: 0,
            modhelp: 0,
            size: 0,
            bounty: 0,
            rewarded: 0,
            lastRevivalTime: 0
          };
          usersInfo.set(userId, user);
        }
        if (range && !(time >= range[0] && time < range[1])) continue;
        if (REVIVAL_TYPES.has(type)) {
          let uid = entry.helpPostId + "_" + entry.topicId;
          if (dedup.has(uid)) continue;
          dedup.add(uid);
          let reward = REWARDS[type];
          if (reward === undefined) {
            throw new Error("Reward for " + type + " is undefined");
          }
          if (type === Log.TYPE_REVIVAL_PS) {
            user.full++;
          } else if (type === Log.TYPE_REVIVAL_OS) {
            user.screens++;
          } else if (type === Log.TYPE_REVIVAL_OP) {
            user.posters++;
          } else if (type === Log.TYPE_REVIVAL_M) {
            user.modhelp++;
          } else {
            throw new Error("Unknown revival type: " + type);
          }
          user.topics += reward.mcount;
          if (user.topics <= NEWBIE_BONUS && reward.newbie) {
            reward = reward.newbie;
          }
          user.size += entry.torSize * reward.msize;
          user.bounty += Math.round(entry.torSize * reward.mreward +
                                    reward.preward);
          user.lastRevivalTime = time;
          topicsInfo.set(entry.topicId, {userId, type, time,
                                         helpPostId: entry.helpPostId});
        } else if (type === TYPE_REWARD) {
          user.rewarded += entry.rewardSize;
          globalInfo.lastRewardTime = time;
        }
      }
      for (let [userId, info] of usersInfo) {
        info.topics += Math.floor(info.posters / POSTERS_FOR_TOPIC);
      }
      await loadUsers(usersInfo);
      return {users: usersInfo, topics: topicsInfo, global: globalInfo};
    }
    async function loadUsers(usersInfo) {
      let doc = null;
      let cache = Store.get("users") || {};
      let save = false;
      for (let [userId, info] of usersInfo) {
        if (!cache[userId]) {
          if (!doc) doc = document.implementation.createHTMLDocument();
          cache[userId] = await getUserName(userId, doc);
          save = true;
        }
        info.userName = cache[userId];
      }
      if (save) Store.set("users", cache);
      return usersInfo;
    }
    function clearUserNames() {
      Store.set("users", null);
    }
    function topicTextInfo(topicId, summary) {
      let topic = summary.topics.get(topicId);
      if (!topic) return null;
      let user = summary.users.get(topic.userId);
      user = user ? user.userName : topic.userId;
      let time = new Date(topic.time);
      time = `${time.getFullYear()}-${pad(time.getMonth()+1, 2, "0")}-` +
        `${pad(time.getDate(), 2, "0")} ${pad(time.getHours(), 2, "0")}:` +
        `${pad(time.getMinutes(), 2, "0")}:${pad(time.getSeconds(), 2, "0")}`;
      let type;
      if (topic.type === Log.TYPE_REVIVAL_PS) type = "П+С";
      else if (topic.type === Log.TYPE_REVIVAL_OS) type = "С";
      else if (topic.type === Log.TYPE_REVIVAL_OP) type = "П";
      else if (topic.type === Log.TYPE_REVIVAL_M) type = "М";
      return {user, userId: topic.userId, time, type,
              helpPostId: topic.helpPostId};
    }
    return {revival, reward, loadEntries, summarize, topicTextInfo,
            clearUserNames,
            TYPE_REVIVAL_PS, TYPE_REVIVAL_OS, TYPE_REVIVAL_OP, TYPE_REWARD,
            TYPE_REVIVAL_M, TYPE_NOT_COUNT};
  })();
  const Viewer = (() => {
    let entries;
    let displayLimit;
    let showHidden = false;
    let hiddenUsers;
    function init() {
      $(".topmenu .tRight > a:last-of-type").before(
        $("<a>")
          .text("PRL")
          .prop("href", "#")
          .click((event) => {
            event.preventDefault();
            let shadow = new Shadow();
            open(true)
              .catch((error) => {
                showError(error);
              })
              .finally(() => {
                shadow.remove();
              });
          }),
        " · ");
    }
    async function open(reload, limit) {
      if (reload) entries = await Log.loadEntries();
      hiddenUsers = Store.get("hiddenUsers") || {};
      let summary = await Log.summarize(entries, limit && limitToRange(limit));
      let form = $("<div>").attr({"id": "pla-prl-form", "class": "pla-form"});
      $("<style>").text(`
        .pla-fcenter {
          position: fixed; z-index: 1000; left: 0; right: 0; top: 0;
          bottom: 0; display: flex;
        }
        .pla-form {
          margin: auto; display: flex; flex-direction: column;
          background: #E5E5E5; border: 1px solid #C4C4C4; padding: 5px;
        }
        .pla-form .tablesorter u {display: none;}
      `).appendTo(form);
      showCurrentTopic(summary, form);
      let table = makeTable(summary);
      table.css("margin-bottom", "0.5em");
      table.tablesorter();
      table.find("th").first().click();
      form.append(
        $("<div>")
          .css("margin-bottom", "0.5em")
          .append(
            "Показаны данные за ",
            $("<span>")
              .addClass("a-like")
              .click(limit, setLimit)
              .text(limit || "все время"),
            ".",
            $("<span>")
              .css("float", "right")
              .addClass("a-like")
              .text("Очистить кэш юзеров")
              .click(clearUsers)),
        table,
        $("<div>")
          .css("margin-bottom", "0.5em")
          .append(
            $("<span>")
              .addClass("a-like")
              .click(toggleHidden)
              .attr("title",
                    "Нажмите правой кнопкой мыши на юзере для скрытия")
              .text(showHidden ? "Показать обычных юзеров"
                    : "Показать скрытых юзеров"),
            $("<span>")
              .addClass("a-like")
              .css({"float": "right", "display": displayLimit ? "none" : ""})
              .click(openRewardable)
              .text("Открыть профили награждаемых")),
        $("<div>")
          .css("margin", "auto")
          .append(
            $("<input>").attr("type", "button").val("Экспорт в CSV")
              .click(summary.users, exportCSV),
            " ",
            $("<input>").attr("type", "button").val("Копировать").click(copy),
            " ",
            $("<input>").attr("type", "button").val("Закрыть").click(close)));
      $("<div>")
        .addClass("pla-fcenter")
        .append(form)
        .appendTo(document.body);
    }
    function showCurrentTopic(summary, form) {
      let info = Log.topicTextInfo(getTopicId(), summary);
      if (!info) return;
      let {user, userId, time, type, helpPostId} = info;
      form.append(
        $("<div>")
          .append(
            `Последнее действие с текущим топиком: `,
            $("<a>")
              .addClass("gen")
              .text(user)
              .attr("href", "profile.php?mode=viewprofile&u=" + userId),
            ", ",
            $("<b>").text(type),
            `, ${time}, `,
            $("<a>")
              .addClass("gen")
              .text("пост")
              .attr("href", `viewtopic.php?p=${helpPostId}#${helpPostId}`),
            "<hr>"));
    }
    function makeTable(summary) {
      let tbody = $("<tbody>").css("text-align", "right");
      for (let [userId, info] of summary.users) {
        if (showHidden !== !!hiddenUsers[userId]) continue;
        let unrewarded = info.bounty - info.rewarded;
        let rewardable = !displayLimit && unrewarded;
        $("<tr>").addClass("row1").append(
          $("<td>").append(
            $("<a>")
              .addClass("gen" + (rewardable ? " pla-prl-rewardable" : ""))
              .attr("href", "profile.php?mode=viewprofile&u=" + userId)
              .data("userId", userId)
              .contextmenu(hideUser)
              .text(info.userName)),
          $("<td>").text(info.topics),
          $("<td>").text(info.modhelp),
          $("<td>").text(info.full),
          $("<td>").text(info.screens),
          $("<td>").text(info.posters),
          $("<td>").append(
            $("<u>").text(info.size),
            formatSize(info.size)),
          $("<td>").append(
            $("<u>").text(info.bounty),
            formatSize(info.bounty)),
          $("<td>").append(
            $("<u>").text(info.rewarded),
            formatSize(info.rewarded)),
          $("<td>").append(
            $("<u>").text(unrewarded),
            formatSize(unrewarded)))
          .appendTo(tbody);
      }
      let icon = "<span class='tbs-icon'>  </span>";
      let columns = [["text", "Юзер"],
                     ["digit", "Раздач"],
                     ["digit", "М"],
                     ["digit", "П+С"],
                     ["digit", "C"],
                     ["digit", "П"],
                     ["digit", "Объем"],
                     ["digit", "К списанию"],
                     ["digit", "Списано"],
                     ["digit", "Осталось"],
                    ].map(c => "<th class=\"{sorter: '" + c[0] + "'}\">" +
                          c[1] + icon + "</th>").join("");
      return $("<table>")
        .addClass("forumline tablesorter")
        .append("<thead><tr>" + columns + "</tr></thead>", tbody);
    }
    function copy(event) {
      let table = $(event.currentTarget).closest(".pla-form").find("table");
      let text = [];
      text.push("[table]");
      $("tr", table).each((i, tr) => {
        text.push("\n[tr]");
        $("td,th", tr).each((i, td) => {
          td = $(td).clone().find("u").remove().end();
          text.push("[tdr]" + td.text().trim() + "[/td]");
        });
        text.push("[/tr]");
      });
      text.push("\n[/table]");
      GM_setClipboard(text.join(""));
    }
    function exportCSV(event) {
      if (displayLimit) {
        if (!confirm("Активен лимит отображения." +
                     " Действительно экспортировать?"))
          return;
      }
      let usersInfo = event.data;
      let rows = [];
      for (let [userId, info] of usersInfo) {
        rows.push([userId, info.userName, info.topics, info.full,
                   info.screens, info.posters, info.size, info.bounty]);
      }
      saveFile("Реаниматоры.csv", rows.map(r => r.join(",")).join("\n"));
    }
    function setLimit(event) {
      let limit = prompt("Введите дату (ГГГГ или ГГГГ-ММ):", event.data || "");
      if (limit) {
        try {
          let value = limit;
          if (value[0] === "<") value = Number(value.slice(1));
          (new Date(value)).toISOString();
        } catch (error) {
          alert("Некорректная дата!");
          return;
        }
      } else {
        limit = null;
      }
      displayLimit = limit;
      close();
      open(false, displayLimit);
    }
    function limitToRange(limit) {
      if (limit[0] === "<") {
        return [0, Number(limit.slice(1))];
      }
      let date = new Date(limit);
      date.setUTCDate(1);
      let start = date.valueOf();
      if (limit.indexOf("-") !== -1) {
        date.setUTCMonth(date.getUTCMonth() + 1);
      } else {
        date.setUTCFullYear(date.getUTCFullYear() + 1);
      }
      let end = date.valueOf();
      return [start, end];
    }
    function toggleHidden(event) {
      let button = $(event.currentTarget);
      showHidden = !showHidden;
      close();
      open(false, displayLimit);
    }
    function hideUser(event) {
      event.preventDefault();
      let button = $(event.currentTarget);
      let userId = button.data("userId");
      if (hiddenUsers[userId]) {
        if (!confirm("Раскрыть юзера " + button.text() + "?")) return;
        delete hiddenUsers[userId];
      } else {
        if (!confirm("Скрыть юзера " + button.text() + "?")) return;
        hiddenUsers[userId] = 1;
      }
      Store.set("hiddenUsers", hiddenUsers);
      button.closest("tr").remove();
    }
    async function openRewardable() {
      let group = await getGroupDownloaded();
      $("#pla-prl-form .pla-prl-rewardable").each((i, link) => {
        let userId = getId("u", link.href);
        if (group[userId] > MIN_DOWNLOADED) wopen(link.href);
      });
    }
    function clearUsers() {
      if (confirm("Очистить кэш юзеров? При следующем запуске их имена" +
                  " будут заново загружены с сервера.")) {
        Log.clearUserNames();
      }
    }
    function close(event) {
      $("#pla-prl-form").closest(".pla-fcenter").remove();
    }
    return {init};
  })();
  async function getGroupDownloaded() {
    let url = document.location.origin + "/forum/groupcp.php?g=" + GROUP_ID;
    let doc = document.implementation.createHTMLDocument();
    doc.documentElement.innerHTML = await jqAjax("get", url);
    let column = $("#gr-members th:contains(Скачано)",
                   doc).prevAll("th").length + 1;
    let group = {};
    $("#gr-members tr[id]", doc).each((i, row) => {
      let userId = row.id.replace("tr-", "");
      let downloaded = $(row).find("td:nth-of-type(" + column + ")").text();
      group[userId] = convertSizeToBytes(downloaded);
    });
    return group;
  }
  async function getLastPostFrom(userId, topicId) {
    let url = document.location.origin + "/forum/search.php?uid=" +
        userId + "&t=" + topicId + "&dm=1";
    let doc = document.implementation.createHTMLDocument();
    doc.documentElement.innerHTML = await jqAjax("get", url);
    let link = $(".message > .post_head > p > a.small[href*='?p=']", doc);
    if (link.length) {
      return getId("p", link.first().prop("href"));
    } else {
      return null;
    }
  }
  async function sendPost(topicId, message, lockTopic) {
    let data = {
      mode: "reply",
      t: topicId.toString(),
      message: message,
      post: "1",
      lock_topic: "on",
      form_token: getFormToken(document.head.innerHTML)
    };
    if (!lockTopic) delete data.lock_topic;
    let url = document.location.origin + "/forum/posting.php";
    let html = await jqAjax("post", url, cp1251.encform(data));
    if (html.indexOf("Сообщение было успешно ") !== -1) {
      let postId = html.match(/#(\d+)".*>Перейти к сообщению/);
      return postId[1];
    }
    if (html.indexOf("В теме есть новые, измененные или непрочитанные") !== -1)
      throw new PostingUnreadError();
    else if (html.indexOf("Редактировать сообщение") !== -1) {
      let postId = html.match(/name="p" value="(\d+)"/)[1];
      throw new PostingCoalesceError(postId);
    } else {
      throw new Error("Неизвестная ошибка при отправке сообщения.");
    }
  }
  class PostingUnreadError extends Error {
    constructor(request) {
      super("В теме есть новые, измененные или непрочитанные сообщения.");
      this.name = this.constructor.name;
    }
  }
  class PostingCoalesceError extends Error {
    constructor(request) {
      super("Форум объединил сообщение с постом " + request);
      this.name = this.constructor.name;
    }
  }
  async function getPostEditFormData(postId) {
    let url = document.location.origin +
        "/forum/posting.php?mode=editpost&p=" + postId;
    let doc = document.implementation.createHTMLDocument();
    doc.documentElement.innerHTML = await jqAjax("get", url);
    let form = doc.querySelector("form.tokenized");
    if (!form) throw new Error("Form is not found!");
    return new FormData(form);
  }
  async function updatePost(data, updateTime) {
    if (updateTime) data.set("update_post_time", "on");
    else data.delete("update_post_time");
    data.set("post", "1");
    data.set("form_token", getFormToken(document.head.innerHTML));
    let body = {};
    for (let key of data.keys()) body[key] = data.get(key);
    let url = document.location.origin + "/forum/posting.php";
    let result = await jqAjax("post", url, cp1251.encform(body));
    if (result.indexOf("Сообщение было успешно изменено") === -1) {
      throw new Error("Unknown error while editing");
    }
  }
  async function removeFromScreensVote(topicId) {
    let url = document.location.origin + "/forum/screens_vote.php";
    let data = {
      mode: "delete",
      t: topicId,
      form_token: getFormToken(document.head.innerHTML)
    };
    let result = await jqAjax("post", url, data);
    try {
      result = JSON.parse(result);
      if (!result.ok) throw 1;
    } catch (error) {
      throw new Error(`Не удалось удалить ${topicId} из списка Screens Vote.`);
    }
  }
  async function getScreensVoteOwner(topicId) {
    let url = document.location.origin + "/forum/screens_vote.php";
    let data = {
      mode: "owner",
      t: topicId
    };
    let result = await jqAjax("post", url, data);
    try {
      result = JSON.parse(result);
      if (!result.ok) throw 1;
      return result.rean_id;
    } catch (error) {
      throw new Error(`Не удалось выяснить реаниматора в Screens Vote` +
                      ` для ${topicId}.`);
    }
  }
  function getTopicId(context) {
    let url = $("#topic-title", context).prop("href");
    return url ? getId("t", url) : null;
  }
  function getUserIdFromPost(post) {
    return getId("u", post.find(".post_btn_2 > a.txtb[href*='&u=']")
                 .prop("href"));
  }
  function getUserNameFromPost(post) {
    return $(".poster_info .nick", post).first().text().trim();
  }
  function getUserIdFromProfile(context) {
    return getId("rid", $("a[href*='?rid=']", context).prop("href"));
  }
  function getSelfId() {
    return getId("u", $(".topmenu a[href*='&u=']").prop("href"));
  }
  async function getUserName(userId, doc) {
    let url = document.location.origin +
        "/forum/tracker.php?rid=" + userId;
    doc.documentElement.innerHTML = await jqAjax("get", url);
    return $("input[name='pn']", doc).val();
  }
  function getPostId(post) {
    return Number(post.id.split("_")[1]);
  }
  function formatSize(size, precision, power) {
    let suffixes = ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"];
    if (precision === undefined) precision = 2;
    if (power === undefined) {
      power = Math.floor(Math.log2(Math.abs(size || 1)) / 10);
    }
    return (size / Math.pow(1024, power)).toFixed(precision) + " " +
      suffixes[power];
  }
  function getContentSize(context) {
    return convertSizeToBytes($(".dl_list b", context).first().text());
  }
  function convertSizeToBytes(size) {
    size = size.split("\xA0");
    size[0] = Number(size[0])
    if (size[1] === "B") {}
    else if (size[1] === "KB") size[0] *= 1024;
    else if (size[1] === "MB") size[0] *= 1024*1024;
    else if (size[1] === "GB") size[0] *= 1024*1024*1024;
    else if (size[1] === "TB") size[0] *= 1024*1024*1024*1024;
    else if (size[1] === "PB") size[0] *= 1024*1024*1024*1024*1024;
    else if (size[1] === "EB") size[0] *= 1024*1024*1024*1024*1024*1024;
    else throw new Error("Unknown size unit: " + size[1]);
    return size[0];
  }
  function getDownloadedInBytes() {
    return Number($("#ratio-expl-raw .leechmed").text());
  }
  function getDownloadedUnitPower() {
    const known = ["B", "KB", "MB", "GB", "TB", "PB", "EB"];
    let unit = $("#ratio-expl .leechmed").text().trim().split("\xA0");
    let power = known.indexOf(unit[1]);
    if (power === -1) {
      throw new Error("Unknown size unit: " + unit[1]);
    }
    return power;
  }
  function pad(number, width, padding) {
    if (!padding) padding = "\u2007";
    number = number.toString();
    while (number.length < width) number = padding + number;
    return number;
  }
  function getId(param, url, noThrow) {
    let match = url.match(new RegExp("[&?]" + param + "=([0-9]+)"));
    if (match) {
      return match[1];
    } else if (!noThrow) {
      throw new TypeError(`Unable to find parameter "${param}" in "${url}".`);
    }
  }
  function compareNum(a, b) {
    return a - b;
  }
  function getFormToken(html) {
    return html.match(/name="form_token"[^>]+?value="([^"]+)"/)[1];
  }
  function isHeadPost(post) {
    return !$(".post_head > p:first-of-type" +
              " > a.small[href*='viewtopic.php?p=']", post).length;
  }
  function showError(error) {
    alert(error.toString());
  }
  const Notification = (() => {
    let area;
    function show(content, id) {
      if (!area) {
        $("<style>").text(`
          #pla-prl-notif-area {
            background: #ececec; border: 1px solid #cad1d5;
            padding: 5px; position: fixed; bottom: 0; right: 0;
          }
          #pla-prl-notif-area:empty {display: none;}
        `).appendTo(document.head);
        area = $("<div>").attr("id", "pla-prl-notif-area")
                         .appendTo(document.body);
      }
      let entry = $("<div>").addClass("pla-prl-notif").append(content);
      if (id) {
        $("#pla-prl-notif-" + id).remove();
        entry.attr("id", "pla-prl-notif-" + id);
      }
      entry.prependTo(area);
      setTimeout(() => { entry.remove(); }, 10000);
    }
    function remove(descendant) {
      $(descendant).closest(".pla-prl-notif").remove();
    }
    return {show, remove};
  })();
  function jqAjax(method, url, data) {
    let deferred;
    if (typeof(method) === "string") {
      deferred = $[method](url, data, null, "html");
    } else {
      deferred = $.ajax(method);
    }
    return Promise.resolve(deferred)
      .catch((xhr) => {
        throw new Error("AJAX error " + xhr.status + " " + xhr.statusText);
      });
  }
  function saveFile(name, data) {
    let url = URL.createObjectURL(new Blob([data], {type: "text/plain"}));
    let a = $("<a>")
      .prop({href: url, download: name})
      .appendTo(document.body)
    a.get(0).click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  function wopen(url) {
    window.open(url, null, "noopener,noreferrer");
  }
  const Store = (() => {
    function get(name) {
      let value = GM_getValue(name);
      if (value !== undefined) {
        try {
          value = JSON.parse(value);
        } catch (e) {
          value = undefined;
        }
      }
      return value;
    }
    function set(name, value) {
      GM_setValue(name, JSON.stringify(value));
    }
    return {get, set};
  })();
  class Shadow {
    constructor() {
      this._outer = $("<div>")
        .css({background: "rgba(0,0,0,0.5)", left: 0, top: 0, width: "100%",
              height: "100%", position: "fixed", "z-index": 10000})
        .append(this._box)
        .appendTo(document.body);
    }
    remove() {
      this._outer.remove();
    }
  }
  const cp1251 = (() => {
    // https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/bestfit1251.txt
    const table = new Map([
      [0x0402, 0x80], [0x0403, 0x81], [0x201a, 0x82], [0x0453, 0x83],
      [0x201e, 0x84], [0x2026, 0x85], [0x2020, 0x86], [0x2021, 0x87],
      [0x20ac, 0x88], [0x2030, 0x89], [0x0409, 0x8a], [0x2039, 0x8b],
      [0x040a, 0x8c], [0x040c, 0x8d], [0x040b, 0x8e], [0x040f, 0x8f],
      [0x0452, 0x90], [0x2018, 0x91], [0x2019, 0x92], [0x201c, 0x93],
      [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
      [0x0098, 0x98], [0x2122, 0x99], [0x0459, 0x9a], [0x203a, 0x9b],
      [0x045a, 0x9c], [0x045c, 0x9d], [0x045b, 0x9e], [0x045f, 0x9f],
      [0x00a0, 0xa0], [0x040e, 0xa1], [0x045e, 0xa2], [0x0408, 0xa3],
      [0x00a4, 0xa4], [0x0490, 0xa5], [0x00a6, 0xa6], [0x00a7, 0xa7],
      [0x0401, 0xa8], [0x00a9, 0xa9], [0x0404, 0xaa], [0x00ab, 0xab],
      [0x00ac, 0xac], [0x00ad, 0xad], [0x00ae, 0xae], [0x0407, 0xaf],
      [0x00b0, 0xb0], [0x00b1, 0xb1], [0x0406, 0xb2], [0x0456, 0xb3],
      [0x0491, 0xb4], [0x00b5, 0xb5], [0x00b6, 0xb6], [0x00b7, 0xb7],
      [0x0451, 0xb8], [0x2116, 0xb9], [0x0454, 0xba], [0x00bb, 0xbb],
      [0x0458, 0xbc], [0x0405, 0xbd], [0x0455, 0xbe], [0x0457, 0xbf],
      [0x0410, 0xc0], [0x0411, 0xc1], [0x0412, 0xc2], [0x0413, 0xc3],
      [0x0414, 0xc4], [0x0415, 0xc5], [0x0416, 0xc6], [0x0417, 0xc7],
      [0x0418, 0xc8], [0x0419, 0xc9], [0x041a, 0xca], [0x041b, 0xcb],
      [0x041c, 0xcc], [0x041d, 0xcd], [0x041e, 0xce], [0x041f, 0xcf],
      [0x0420, 0xd0], [0x0421, 0xd1], [0x0422, 0xd2], [0x0423, 0xd3],
      [0x0424, 0xd4], [0x0425, 0xd5], [0x0426, 0xd6], [0x0427, 0xd7],
      [0x0428, 0xd8], [0x0429, 0xd9], [0x042a, 0xda], [0x042b, 0xdb],
      [0x042c, 0xdc], [0x042d, 0xdd], [0x042e, 0xde], [0x042f, 0xdf],
      [0x0430, 0xe0], [0x0431, 0xe1], [0x0432, 0xe2], [0x0433, 0xe3],
      [0x0434, 0xe4], [0x0435, 0xe5], [0x0436, 0xe6], [0x0437, 0xe7],
      [0x0438, 0xe8], [0x0439, 0xe9], [0x043a, 0xea], [0x043b, 0xeb],
      [0x043c, 0xec], [0x043d, 0xed], [0x043e, 0xee], [0x043f, 0xef],
      [0x0440, 0xf0], [0x0441, 0xf1], [0x0442, 0xf2], [0x0443, 0xf3],
      [0x0444, 0xf4], [0x0445, 0xf5], [0x0446, 0xf6], [0x0447, 0xf7],
      [0x0448, 0xf8], [0x0449, 0xf9], [0x044a, 0xfa], [0x044b, 0xfb],
      [0x044c, 0xfc], [0x044d, 0xfd], [0x044e, 0xfe], [0x044f, 0xff]
    ]);
    class EncodingError extends Error {}
    function encode(input, html) {
      let codeToChar = String.fromCharCode;
      let output = "";
      let length = input.length;
      let src, dst;
      for (let index = 0; index < length; index++) {
        src = input.codePointAt(index);
        if (src <= 0x7F) {
          output += codeToChar(src);
        } else if ((dst = table.get(src)) !== undefined) {
          output += codeToChar(dst);
        } else if (!html) {
          throw new EncodingError("Non-representable char at " + index);
        } else {
          output += "&#" + src.toString(10) + ";";
          if (src > 0xFFFF) index++;
        }
      }
      return output;
    }
    // https://url.spec.whatwg.org/#application-x-www-form-urlencoded-percent-encode-set
    function encpercent(input, html, spaceAsPlus) {
      return encode(input, html)
        .replace(/[^A-Za-z0-9*._-]/g, (c) => {
          if (c === " " && spaceAsPlus) {
            c = "+";
          } else {
            c = c.charCodeAt(0);
            c = (c > 0xF ? "%" : "%0") + c.toString(16).toUpperCase();
          }
          return c;
        });
    }
    function encform(data) {
      let result = [];
      for (let key in data) {
        result.push(key + "=" + encpercent(data[key], true, true));
      }
      return result.join("&");
    }
    return {encode, encpercent, encform, EncodingError};
  })();
  init();
})();