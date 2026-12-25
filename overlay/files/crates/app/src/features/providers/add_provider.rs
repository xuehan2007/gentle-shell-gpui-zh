use gpui_kit::*;
use gpui_kit::assets::IconName;
use gpui_kit::component::{Icon, Sizable as _, h_flex};
use gpui_kit::prelude::FluentBuilder as _;

use super::render::notice;
use super::{ProvidersEvent, ProvidersView};
use crate::shared::button::ActionButton;
use crate::shared::{language, ui};

impl ProvidersView {
    pub(super) fn render_add_form(&self, cx: &mut Context<Self>) -> Div {
        use gpui_kit::component::input::Input;
        use gpui_kit::component::{Sizable as _, v_flex};
        let error = self.add_error.clone();
        let presets: [(&str, &str, &str); 5] = [
            ("openai", "https://api.openai.com/v1", "gpt-5, gpt-5-mini"),
            ("deepseek", "https://api.deepseek.com/v1", "deepseek-chat, deepseek-reasoner"),
            ("openrouter", "https://openrouter.ai/api/v1", "openai/gpt-4o, anthropic/claude-sonnet-4"),
            ("anthropic", "https://api.anthropic.com/v1", "claude-sonnet-4, claude-opus-4"),
            ("gemini", "https://generativelanguage.googleapis.com/v1beta", "gemini-2.5-pro, gemini-2.5-flash"),
        ];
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
                h_flex().gap_2().flex_wrap().children(presets.iter().enumerate().map(
                    |(i, (name, url, models))| {
                        let name = name.to_string();
                        let url = url.to_string();
                        let models = models.to_string();
                        ActionButton::new(("providers-add-preset", i))
                            .secondary()
                            .small()
                            .label(name.clone())
                            .on_click(cx.listener(move |this, _, window, cx| {
                                this.add_name.update(cx, |s, cx| s.set_value(name.clone(), window, cx));
                                this.add_base_url.update(cx, |s, cx| s.set_value(url.clone(), window, cx));
                                this.add_models.update(cx, |s, cx| s.set_value(models.clone(), window, cx));
                                cx.notify();
                            }))
                    },
                )),
            )
            .child(v_flex().gap_1().child(div().text_xs().text_color(ui::muted()).child(language::text(cx, "providers.add.name"))).child(ui::field().child(Input::new(&self.add_name).appearance(false).small())))
            .child(v_flex().gap_1().child(div().text_xs().text_color(ui::muted()).child(language::text(cx, "providers.add.base_url"))).child(ui::field().child(Input::new(&self.add_base_url).appearance(false).small())))
            .child(v_flex().gap_1().child(div().text_xs().text_color(ui::muted()).child(language::text(cx, "providers.add.api_key"))).child(ui::field().child(Input::new(&self.add_api_key).appearance(false).small())))
            .child(v_flex().gap_1().child(div().text_xs().text_color(ui::muted()).child(language::text(cx, "providers.add.models"))).child(ui::field().child(Input::new(&self.add_models).appearance(false).small())))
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

    fn save_custom_provider(&mut self, cx: &mut Context<Self>) {
        let name = self.add_name.read(cx).value().trim().to_string();
        let url = self.add_base_url.read(cx).value().trim().to_string();
        let key = self.add_api_key.read(cx).value().trim().to_string();
        let models = self.add_models.read(cx).value().trim().to_string();
        let agent = pi_rpc::this_computer_homes().agent;
        match crate::features::settings::save_custom_provider(&agent, &name, &url, &key, &models) {
            Ok(()) => {
                self.add_open = false;
                self.add_error = None;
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
