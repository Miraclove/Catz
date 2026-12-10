#[derive(Clone, Copy, Debug, Eq, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Channel {
    #[serde(rename = "github")]
    GitHub,
    MicrosoftStore,
    MacAppStore,
}

impl Channel {
    pub fn current() -> Self {
        match env!("CATZ_DISTRIBUTION_CHANNEL") {
            "github" => Self::GitHub,
            "microsoft-store" => Self::MicrosoftStore,
            "mac-app-store" => Self::MacAppStore,
            _ => unreachable!("Distribution channel is validated by build.rs"),
        }
    }

    pub fn uses_github_updates(self) -> bool {
        self == Self::GitHub
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_the_frontend_channels_and_limits_github_updates_to_github_builds() {
        for (channel, id) in [
            (Channel::GitHub, "github"),
            (Channel::MicrosoftStore, "microsoftStore"),
            (Channel::MacAppStore, "macAppStore"),
        ] {
            assert_eq!(serde_json::to_value(channel).unwrap(), serde_json::json!(id));
            assert_eq!(channel.uses_github_updates(), id == "github");
        }
    }

    #[test]
    fn uses_the_channel_selected_for_the_build() {
        let expected = match env!("CATZ_DISTRIBUTION_CHANNEL") {
            "microsoft-store" => "microsoftStore",
            "mac-app-store" => "macAppStore",
            _ => "github",
        };
        assert_eq!(serde_json::to_value(Channel::current()).unwrap(), expected);
    }
}
