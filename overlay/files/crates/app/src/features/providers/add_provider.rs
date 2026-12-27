use gpui_kit::*;
use gpui_kit::assets::IconName;
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::{Icon, Sizable as _, h_flex};
use gpui_kit::prelude::FluentBuilder as _;

use super::render::notice;
use super::{ProvidersEvent, ProvidersView};
use crate::features::settings::providers_ui::{
    PRESETS, PROTOCOLS, detect_protocol_all, fetch_models_any, protocol_label, save_provider_entry,
    test_model_any, trim_base,
};
use crate::shared::button::ActionButton;
use crate::shared::{language, ui};

impl ProvidersView {
    pub(super) fn render_add_form(&self, cx: &mut Context<Self>) -> Div {
        use gpui_kit::component::input::Input;
        use gpui_kit::component::v_flex;
        let error = self.add_error.clone();
        let protocol = self.add_protocol.clone();
        let busy = self.add_busy.clone();
        let busy_flag = busy.is_some();
        let notice_view = self.add_notice.clone().map(|(ok, text)| {
            let color = if ok { ui::success() } else { ui::danger() };
            h_flex()
                .gap_1p5()
                .items_start()
                .child(
                    Icon::new(if ok { IconName::Check } else { IconName::CircleAlert })
                        .xsmall()
                        .text_color(color),
                )
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .text_xs()
                        .text_color(color)
                        .child(text),
                )
        });
        let busy_row = busy.clone().map(|text| {
            h_flex()
                .gap_1p5()
                .items_center()
                .child(Spinner::new().xsmall().color(ui::muted()))
                .child(div().text_xs().text_color(ui::muted()).child(text))
        });
        let choices = self.add_choices.clone();
        let choices_view = (choices.len() > 1).then(|| {
            h_flex().gap_2().flex_wrap().children(choices.iter().enumerate().map(
                |(i, (api, base, ids))| {
                    let api = api.clone();
                    let base = base.clone();
                    let ids = ids.clone();
                    let selected = api == protocol;
                    ActionButton::new(("providers-add-detected", i))
                        .when(selected, |button| button.primary())
                        .when(!selected, |button| button.secondary())
                        .small()
                        .label(format!("{} ({})", protocol_label(cx, &api), ids.len()))
                        .on_click(cx.listener(move |this, _, window, cx| {
                            this.add_protocol = api.clone();
                            this.add_base_url.update(cx, |state, cx| {
                                state.set_value(base.clone(), window, cx);
                            });
                            this.add_models.update(cx, |state, cx| {
                                state.set_value(ids.join(", "), window, cx);
                            });
                            cx.notify();
                        }))
                },
            ))
        });
        v_flex()
            .gap_3()
            .child(
                h_flex()
                    .gap_2()
                    .items_center()
                    .child(
                        div()
                            .text_sm()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(ui::fg())
                            .child(language::text(cx, "providers.add.title")),
                    )
                    .child(div().flex_1())
                    .child(
                        ActionButton::new("providers-add-back")
                            .ghost()
                            .small()
                            .icon(Icon::new(IconName::ArrowLeft))
                            .label(language::text(cx, "providers.add.back"))
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.add_open = false;
                                this.add_error = None;
                                this.add_busy = None;
                                this.add_notice = None;
                                this.add_choices.clear();
                                cx.notify();
                            })),
                    ),
            )
            .child(
                div()
                    .text_sm()
                    .text_color(ui::muted())
                    .child(language::text(cx, "providers.add.hint")),
            )
            .child(
                h_flex().gap_2().flex_wrap().children(PRESETS.iter().enumerate().map(
                    |(i, (name, url, api, models))| {
                        let name = name.to_string();
                        let url = url.to_string();
                        let api = api.to_string();
                        let models = models.to_string();
                        ActionButton::new(("providers-add-preset", i))
                            .secondary()
                            .small()
                            .label(name.clone())
                            .on_click(cx.listener(move |this, _, window, cx| {
                                this.add_name.update(cx, |s, cx| s.set_value(name.clone(), window, cx));
                                this.add_base_url.update(cx, |s, cx| s.set_value(url.clone(), window, cx));
                                this.add_models.update(cx, |s, cx| s.set_value(models.clone(), window, cx));
                                this.add_protocol = api.clone();
                                this.add_notice = None;
                                this.add_choices.clear();
                                cx.notify();
                            }))
                    },
                )),
            )
            .child(
                v_flex()
                    .gap_1()
                    .child(
                        div()
                            .text_xs()
                            .text_color(ui::muted())
                            .child(language::text(cx, "providers.protocol.label")),
                    )
                    .child(h_flex().gap_2().flex_wrap().children(
                        PROTOCOLS.iter().enumerate().map(|(i, (id, _))| {
                            let id = id.to_string();
                            let selected = protocol == id;
                            ActionButton::new(("providers-add-protocol", i))
                                .when(selected, |button| button.primary())
                                .when(!selected, |button| button.secondary())
                                .small()
                                .label(protocol_label(cx, &id))
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.add_protocol = id.clone();
                                    this.add_notice = None;
                                    cx.notify();
                                }))
                        }),
                    )),
            )
            .child(v_flex().gap_1().child(div().text_xs().text_color(ui::muted()).child(language::text(cx, "providers.add.name"))).child(ui::field().child(Input::new(&self.add_name).appearance(false).small())))
            .child(v_flex().gap_1().child(div().text_xs().text_color(ui::muted()).child(language::text(cx, "providers.add.base_url"))).child(ui::field().child(Input::new(&self.add_base_url).appearance(false).small())))
            .child(
                h_flex()
                    .gap_2()
                    .items_center()
                    .flex_wrap()
                    .child(
                        ActionButton::new("providers-add-detect")
                            .secondary()
                            .small()
                            .icon(Icon::new(IconName::Search))
                            .label(language::text(cx, "providers.check.detect"))
                            .disabled(busy_flag)
                            .on_click(cx.listener(|this, _, window, cx| this.add_detect(window, cx))),
                    )
                    .child(
                        ActionButton::new("providers-add-fetch")
                            .secondary()
                            .small()
                            .icon(Icon::new(IconName::RefreshCw))
                            .label(language::text(cx, "providers.check.fetch"))
                            .disabled(busy_flag)
                            .on_click(cx.listener(|this, _, window, cx| this.add_fetch(window, cx))),
                    )
                    .children(busy_row),
            )
            .children(choices_view)
            .child(
                div()
                    .text_xs()
                    .text_color(ui::faint())
                    .child(language::text(cx, "providers.check.hint")),
            )
            .child(v_flex().gap_1().child(div().text_xs().text_color(ui::muted()).child(language::text(cx, "providers.add.api_key"))).child(ui::field().child(Input::new(&self.add_api_key).appearance(false).small())))
            .child(
                v_flex()
                    .gap_1()
                    .child(
                        div()
                            .text_xs()
                            .text_color(ui::muted())
                            .child(language::text(cx, "providers.add.models")),
                    )
                    .child(
                        h_flex()
                            .gap_2()
                            .items_center()
                            .child(
                                div()
                                    .flex_1()
                                    .min_w_0()
                                    .child(ui::field().child(Input::new(&self.add_models).appearance(false).small())),
                            )
                            .child(
                                ActionButton::new("providers-add-test")
                                    .secondary()
                                    .small()
                                    .icon(Icon::new(IconName::Zap))
                                    .label(language::text(cx, "providers.check.test"))
                                    .disabled(busy_flag)
                                    .on_click(cx.listener(|this, _, window, cx| this.add_test(window, cx))),
                            ),
                    ),
            )
            .children(notice_view)
            .children(error.map(|text| notice(IconName::CircleAlert, ui::danger(), text)))
            .child(
                h_flex().justify_end().child(
                    ActionButton::new("providers-add-save")
                        .primary()
                        .small()
                        .label(language::text(cx, "providers.add.save"))
                        .on_click(cx.listener(|this, _, _, cx| this.save_custom_provider(cx))),
                ),
            )
    }

    fn add_inputs(&self, cx: &App) -> (String, String) {
        (
            self.add_base_url.read(cx).value().trim().to_string(),
            self.add_api_key.read(cx).value().trim().to_string(),
        )
    }

    fn add_detect(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.add_busy.is_some() {
            return;
        }
        let (base, key) = self.add_inputs(cx);
        if base.is_empty() {
            self.add_notice = Some((false, language::text(cx, "providers.check.need_url")));
            cx.notify();
            return;
        }
        self.add_busy = Some(language::text(cx, "providers.check.busy.detect"));
        self.add_notice = None;
        self.add_choices.clear();
        cx.notify();
        let work = cx
            .background_executor()
            .spawn(async move { detect_protocol_all(&base, &key, &[], &[]) });
        cx.spawn_in(window, async move |this, cx| {
            let found = work.await;
            let _ = this.update_in(cx, |this, window, cx| {
                this.add_busy = None;
                match found.first().cloned() {
                    Some((api, working_base, ids)) => {
                        this.add_protocol = api.clone();
                        this.add_models.update(cx, |state, cx| {
                            state.set_value(ids.join(", "), window, cx);
                        });
                        if working_base != trim_base(&this.add_base_url.read(cx).value()) {
                            this.add_base_url.update(cx, |state, cx| {
                                state.set_value(working_base, window, cx);
                            });
                        }
                        let label = protocol_label(cx, &api);
                        let text = language::text(cx, "providers.check.detected")
                            .replacen("{}", &label, 1)
                            .replacen("{}", &ids.len().to_string(), 1);
                        this.add_notice = Some((true, text));
                        this.add_choices = found;
                    }
                    None => {
                        this.add_notice = Some((
                            false,
                            language::text(cx, "providers.check.failed")
                                .replace("{}", "no protocol answered"),
                        ));
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn add_fetch(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.add_busy.is_some() {
            return;
        }
        let api = self.add_protocol.clone();
        let (base, key) = self.add_inputs(cx);
        if base.is_empty() {
            self.add_notice = Some((false, language::text(cx, "providers.check.need_url")));
            cx.notify();
            return;
        }
        self.add_busy = Some(language::text(cx, "providers.check.busy.fetch"));
        self.add_notice = None;
        cx.notify();
        let work = cx
            .background_executor()
            .spawn(async move { fetch_models_any(&api, &base, &key, &[], &[]) });
        cx.spawn_in(window, async move |this, cx| {
            let result = work.await;
            let _ = this.update_in(cx, |this, window, cx| {
                this.add_busy = None;
                match result {
                    Ok((working_base, ids)) => {
                        this.add_models.update(cx, |state, cx| {
                            state.set_value(ids.join(", "), window, cx);
                        });
                        if working_base != trim_base(&this.add_base_url.read(cx).value()) {
                            this.add_base_url.update(cx, |state, cx| {
                                state.set_value(working_base, window, cx);
                            });
                        }
                        let text = language::text(cx, "providers.check.fetched")
                            .replace("{}", &ids.len().to_string());
                        this.add_notice = Some((true, text));
                    }
                    Err(err) => {
                        this.add_notice = Some((
                            false,
                            language::text(cx, "providers.check.failed").replace("{}", &err),
                        ));
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn add_test(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.add_busy.is_some() {
            return;
        }
        let api = self.add_protocol.clone();
        let (base, key) = self.add_inputs(cx);
        let model = self
            .add_models
            .read(cx)
            .value()
            .split(',')
            .next()
            .unwrap_or_default()
            .trim()
            .to_string();
        if base.is_empty() {
            self.add_notice = Some((false, language::text(cx, "providers.check.need_url")));
            cx.notify();
            return;
        }
        if model.is_empty() {
            self.add_notice = Some((false, language::text(cx, "providers.check.need_model")));
            cx.notify();
            return;
        }
        self.add_busy = Some(language::text(cx, "providers.check.busy.test"));
        self.add_notice = None;
        cx.notify();
        let work = cx
            .background_executor()
            .spawn(async move { test_model_any(&api, &base, &key, &[], &[], &model) });
        cx.spawn_in(window, async move |this, cx| {
            let result = work.await;
            let _ = this.update_in(cx, |this, _, cx| {
                this.add_busy = None;
                match result {
                    Ok((_, model)) => {
                        let text = language::text(cx, "providers.check.ok").replace("{}", &model);
                        this.add_notice = Some((true, text));
                    }
                    Err(err) => {
                        this.add_notice = Some((
                            false,
                            language::text(cx, "providers.check.failed").replace("{}", &err),
                        ));
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn save_custom_provider(&mut self, cx: &mut Context<Self>) {
        let name = self.add_name.read(cx).value().trim().to_string();
        let url = self.add_base_url.read(cx).value().trim().to_string();
        let key = self.add_api_key.read(cx).value().trim().to_string();
        let models = self.add_models.read(cx).value().trim().to_string();
        let api = self.add_protocol.clone();
        let agent = pi_rpc::this_computer_homes().agent;
        match save_provider_entry(&agent, &name, &api, &url, &key, &models, None, "", "", "", "", "") {
            Ok(()) => {
                self.add_open = false;
                self.add_error = None;
                self.add_busy = None;
                self.add_notice = None;
                self.add_choices.clear();
                self.reload_providers(cx);
            }
            Err(err) => {
                self.add_error = Some(err);
                cx.notify();
            }
        }
    }

    fn reload_providers(&mut self, cx: &mut Context<Self>) {
        if let Some(helper) = &self.helper {
            
        }
        cx.emit(ProvidersEvent::Changed(None));
        cx.notify();
    }
}
