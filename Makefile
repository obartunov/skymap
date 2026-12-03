# Карта звёздного неба — сборка и проверки.
#
#   make          собрать dist/skymap.html (с комментариями, для разбора)
#   make release  собрать поставку: тот же код без комментариев
#   make check    собрать и прогнать все стенды (UNIT)
#   make mobile-check  настоящий браузер, мобильный экран, касания (BROWSER)
#   make проба    можно ли ставить красную пробу (разрушительную)
#   make гейт     всё разом: обе сборки, стенды, браузер — одним ответом
#   make data     пересобрать каталоги из исходников skyc (нужен /astrodata)
#   make dist     тарбол для раздачи
#   make clean

PY  ?= python3
OUT  = dist/skymap.html
VER  = 0.3

all: $(OUT)

$(OUT): src/index.html src/style.css src/banner.txt \
        $(wildcard data/*.js) $(wildcard lib/*.js) $(wildcard app/*.js) build.py
	$(PY) build.py

# Поставка: тот же код, но без комментариев разработки. В дереве они
# остаются целиком — это история решений; человеку на телефоне они не
# нужны и стоят треть файла. Стенды обязаны проходить и здесь: очистка
# не имеет права менять поведение.
science:
	$(PY) tools/build-science.py

# Scoped SkyCraft historical experiment; does not change the SkyMap release.
uranus:
	$(PY) tools/skycraft/build-uranus.py
	node tools/skycraft/uranus-replay.mjs --request > dist/skycraft-uranus-request.json
	node tools/skycraft/uranus-replay.mjs < dist/skycraft-uranus-request.json > dist/skycraft-uranus-result.json
	$(PY) tools/skycraft/uranus-view.py dist/skycraft-uranus.html < dist/skycraft-uranus-result.json

release:
	$(PY) build.py release
	@fail=0; for t in tests/*.mjs; do \
	  printf '%-18s ' "$$t"; \
	  if node "$$t" >/dev/null 2>&1; then echo ok; else echo FAIL; fail=1; fi; \
	done; \
	echo; [ $$fail = 0 ] && echo "поставка собрана, стенды прошли" || { echo "есть провалы"; exit 1; }

check: $(OUT)
	@fail=0; for t in tests/*.mjs; do \
	  printf '%-18s ' "$$t"; \
	  if node "$$t" >/dev/null 2>&1; then echo ok; else echo FAIL; fail=1; fi; \
	done; \
	echo; [ $$fail = 0 ] && echo "все стенды прошли" || { echo "есть провалы"; exit 1; }

# MOBILE-CHECK-0. Стенды поднимают карту в поддельном документе, который
# отдаёт элемент на любой getElementById: пропажу разметки и наезды в
# раскладке им не поймать. Здесь настоящий Chromium с мобильным экраном и
# касаниями. Браузер берётся по лесенке: $CHROME → системный → dev-fallback
# из npm; ничего нет — честный отказ. Карта остаётся без зависимостей:
# npm живёт только в tools/mobile-check.
mobile-check: $(OUT)
	@cd tools/mobile-check && { [ -d node_modules ] || npm ci --no-audit --no-fund; } && node check.mjs
	@cd tools/mobile-check && node earth-gestures.mjs

# Снимки панорамы горизонта (SUN-PANORAMA-1, приёмка A–H). Не часть
# гейта: гейт отвечает «сломано или нет», а это картинки для человека.
panorama-shot: $(OUT)
	@cd tools/mobile-check && { [ -d node_modules ] || npm ci --no-audit --no-fund; } && node panorama-shot.mjs

# ── Гейт ─────────────────────────────────────────────────────────────
# Одна команда, один ответ. Заведена не для удобства, а против моей же
# ошибки: `make check | grep FAIL` отдаёт код возврата ГРЕПА, а не make,
# и цепочка `make check | grep … && git commit` спокойно коммитит на
# красном стенде. За две сессии так вышло трижды.
#
# Стенды гоняются на ОБЕИХ сборках. Читаемая и поставка — разные тексты:
# в читаемой остаются комментарии, и проверка, читающая текст сборки,
# может быть верна для одной и лгать на другой. Однажды так и было.
#
# Последняя строка — приговор. Если её нет, значит что-то упало: гейт
# нельзя «почти пройти».
гейт:
	@$(PY) build.py >/dev/null
	@$(MAKE) --no-print-directory check
	@$(PY) build.py release >/dev/null
	@$(MAKE) --no-print-directory check
	@$(MAKE) --no-print-directory mobile-check
	@cd tools/mobile-check && node geometry.mjs
	@cd tools/mobile-check && node analemma-check.mjs
	@cd tools/mobile-check && node occultation.mjs
	@$(PY) build.py >/dev/null
	@echo
	@echo "ГЕЙТ ПРОЙДЕН: обе сборки, стенды и браузер"

# ── Красная проба ────────────────────────────────────────────────────
# Красная проба — это НАРОЧНАЯ порча: вернуть дефект и посмотреть, поймает
# ли его стенд. Проба, которая ничего не роняет, ничего и не доказывает,
# поэтому портить приходится по-настоящему.
#
# Опасность у неё одна и неочевидная: откатывают пробу обычно через
# `git checkout -- файл`, а он возвращает файл к последнему КОММИТУ. Если
# в том же файле лежала ещё не закоммиченная починка — она уходит вместе
# с пробой, молча и без следа. За одну сессию это случилось дважды; во
# второй раз пропажу заметил стенд, но рассчитывать на это нельзя.
#
# Поэтому правило простое: проба ставится только поверх сохранённой
# работы. Заслон здесь, а не в чьей-то памяти:
проба:
	@if [ -n "$$(git status --porcelain)" ]; then 	  echo "дерево грязное — красную пробу ставить нельзя:"; 	  git status --short; 	  echo; 	  echo "сперва сохраните работу (git commit или git stash),"; 	  echo "потом портите, потом откатывайте: git checkout -- ."; 	  exit 1; 	fi
	@echo "дерево чистое — пробу можно ставить."
	@echo "откат: git checkout -- .   (вернёт к $$(git rev-parse --short HEAD))"

# Пересборка каталогов из дерева skyc. Требует распакованных исходников и
# /astrodata; обычные правки кода этого не требуют.
data:
	cd tools && $(PY) extract.py

verify-data:
	cd tools && for f in *_check.py; do echo "== $$f"; $(PY) $$f || exit 1; done

dist: check
	@rm -rf .pkg && mkdir -p .pkg/skymap-$(VER)
	@cp -r src lib app data tools tests build.py Makefile README.md HANDOFF.md .pkg/skymap-$(VER)/
	@mkdir -p .pkg/skymap-$(VER)/dist && cp $(OUT) .pkg/skymap-$(VER)/dist/
	@tar czf skymap-$(VER).tar.gz -C .pkg skymap-$(VER)
	@rm -rf .pkg
	@echo "skymap-$(VER).tar.gz"

clean:
	rm -rf dist .pkg

.PHONY: all science uranus release check mobile-check panorama-shot data verify-data dist clean
